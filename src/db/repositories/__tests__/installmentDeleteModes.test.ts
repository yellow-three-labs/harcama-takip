import { eq } from 'drizzle-orm';

import {
  accountInsertFromBackup,
  installmentPlanInsertFromBackup,
  parseBackup,
  serializeBackup,
  type BackupData,
} from '../../../lib/backup';
import { computeBalance } from '../../../domain/balance';
import { cardStatementSummary, type CardStatementSummary } from '../../../domain/cardStatement';
import { computeNetWorth } from '../../../domain/netWorth';
import {
  activeCardInstallmentPlanIds,
  refundedInstallmentEntries,
  type RefundedInstallmentEntry,
} from '../../../domain/refundedInstallments';
import { categoryBreakdown, monthlyTotals } from '../../../domain/reports';
import type { AppDatabase } from '../../client';
import {
  accounts as accountsTable,
  installmentItems as itemsTable,
  installmentPlans as plansTable,
  transactions as transactionsTable,
  type Account,
  type InstallmentItemRow,
  type InstallmentPlan,
  type Transaction,
} from '../../schema';
import { createAccount } from '../accounts';
import {
  createTransaction,
  getPaidInstallmentInfo,
  restoreTransaction,
  softDeleteTransaction,
} from '../transactions';
import { createTestDatabase } from '../testing/inMemoryDb';

const today = new Date(2026, 9, 20); // 20 Ekim 2026

interface Ledger {
  accounts: Account[];
  allTransactions: Transaction[];
  activeTransactions: Transaction[];
  plans: InstallmentPlan[];
  items: InstallmentItemRow[];
  refundEntries: RefundedInstallmentEntry[];
}

async function loadLedger(db: AppDatabase): Promise<Ledger> {
  const accounts = await db.select().from(accountsTable);
  const allTransactions = await db.select().from(transactionsTable);
  const plans = await db.select().from(plansTable);
  const items = await db.select().from(itemsTable);
  const activeTransactions = allTransactions.filter((entry) => !entry.deletedAt);
  return {
    accounts,
    allTransactions,
    activeTransactions,
    plans,
    items,
    refundEntries: refundedInstallmentEntries(allTransactions, plans, items),
  };
}

function cardSummary(ledger: Ledger, cardId: string): CardStatementSummary {
  const card = ledger.accounts.find((account) => account.id === cardId)!;
  const included = activeCardInstallmentPlanIds(ledger.allTransactions, ledger.plans);
  const planIds = new Set(
    ledger.plans
      .filter(
        (plan) => !plan.deletedAt && plan.accountId === cardId && included.has(plan.id),
      )
      .map((plan) => plan.id),
  );

  return cardStatementSummary({
    statementDay: card.statementDay!,
    limitMinor: card.creditLimitMinor!,
    today,
    expenses: ledger.activeTransactions
      .filter(
        (entry) =>
          entry.type === 'expense' &&
          entry.accountId === cardId &&
          !entry.installmentPlanId,
      )
      .map((entry) => ({ ...entry, type: 'expense' as const })),
    installmentItems: ledger.items.filter(
      (item) => !item.deletedAt && planIds.has(item.planId),
    ),
    payments: ledger.activeTransactions
      .filter((entry) => entry.type === 'transfer' && entry.toAccountId === cardId)
      .map((entry) => ({ date: entry.date, amountMinor: entry.amountMinor })),
  });
}

function ledgerEntries(ledger: Ledger) {
  return [...ledger.activeTransactions, ...ledger.refundEntries];
}

function monthExpense(ledger: Ledger, month: string): number {
  return monthlyTotals(ledgerEntries(ledger), month, ledger.items).expenseMinor;
}

function cardBalance(ledger: Ledger, card: Account): number {
  return computeBalance(card.openingBalanceMinor, ledgerEntries(ledger), card.id);
}

function netMinor(ledger: Ledger): number {
  return computeNetWorth(ledger.accounts, ledgerEntries(ledger)).netMinor;
}

async function setupCard(db: AppDatabase) {
  return createAccount(db, {
    name: 'Bonus',
    type: 'credit_card',
    statementDay: 15,
    dueDay: 25,
    creditLimitMinor: 2_000_000,
  });
}

function createPurchase(
  db: AppDatabase,
  cardId: string,
  overrides: { amountMinor?: number; count?: number; interestMinor?: number; date?: Date } = {},
) {
  return createTransaction(db, {
    type: 'expense',
    accountId: cardId,
    categoryId: 'market',
    amountMinor: overrides.amountMinor ?? 600_000,
    date: overrides.date ?? new Date(2026, 8, 10),
    installment: {
      count: overrides.count ?? 6,
      interestMinor: overrides.interestMinor ?? 0,
    },
  });
}

describe('taksitli işlem silme modları', () => {
  it('"tamamen sil" hiçbir yerde görünmez; geri alınca eski hâle döner', async () => {
    const { db } = createTestDatabase();
    const card = await setupCard(db);
    const purchase = await createPurchase(db, card.id);
    const before = await loadLedger(db);
    const beforeSummary = cardSummary(before, card.id);

    expect(await getPaidInstallmentInfo(db, purchase.id, today)).toEqual({
      count: 6,
      paidCount: 2,
    });

    await softDeleteTransaction(db, purchase.id, today, 'erase');

    const erased = await loadLedger(db);
    expect(cardSummary(erased, card.id)).toMatchObject({
      currentPeriodMinor: 0,
      nextPeriodMinor: 0,
      availableLimitMinor: 2_000_000,
    });
    expect(monthExpense(erased, '2026-09')).toBe(0);
    expect(monthExpense(erased, '2026-10')).toBe(0);
    expect(cardBalance(erased, card)).toBe(0);
    expect(netMinor(erased)).toBe(0);
    expect(erased.refundEntries).toEqual([]);

    await restoreTransaction(db, purchase.id);

    const restored = await loadLedger(db);
    expect(cardSummary(restored, card.id)).toEqual(beforeSummary);
    expect(cardBalance(restored, card)).toBe(-600_000);
    expect(monthExpense(restored, '2026-09')).toBe(100_000);
    expect(monthExpense(restored, '2026-10')).toBe(100_000);
  });

  it('"iade / iptal" ödenmiş taksitleri her yerde tutarlı sayar; geri alınca plan döner', async () => {
    const { db } = createTestDatabase();
    const card = await setupCard(db);
    const purchase = await createPurchase(db, card.id);
    const before = await loadLedger(db);

    await softDeleteTransaction(db, purchase.id, today, 'refund');

    const refunded = await loadLedger(db);

    // Kart dönemi/limit: yalnızca ödenmiş 2.000,00 TL borç; iptal ayları sıfır.
    expect(cardSummary(refunded, card.id)).toMatchObject({
      currentPeriodMinor: 200_000,
      nextPeriodMinor: 0,
      availableLimitMinor: 1_800_000,
    });

    // Raporlar: her ödenmiş taksit kendi ayında, satın almanın kategorisiyle.
    expect(monthExpense(refunded, '2026-09')).toBe(100_000);
    expect(monthExpense(refunded, '2026-10')).toBe(100_000);
    for (const month of ['2026-11', '2026-12', '2027-01', '2027-02']) {
      expect(monthExpense(refunded, month)).toBe(0);
    }
    expect(categoryBreakdown(ledgerEntries(refunded), [], '2026-09')).toEqual([
      { categoryId: 'market', amountMinor: 100_000, percentage: 100 },
    ]);

    // Bakiye ve net varlık: yalnızca ödenmiş kısım kadar borç.
    expect(cardBalance(refunded, card)).toBe(-200_000);
    expect(computeNetWorth(refunded.accounts, ledgerEntries(refunded))).toMatchObject({
      cardDebtMinor: 200_000,
      netMinor: -200_000,
    });

    // Geri alma: ters kayıtlar tombstonelanır, iade işareti temizlenir.
    await restoreTransaction(db, purchase.id);

    const restored = await loadLedger(db);
    expect(cardSummary(restored, card.id)).toEqual(cardSummary(before, card.id));
    expect(cardBalance(restored, card)).toBe(-600_000);
    for (const month of [
      '2026-09',
      '2026-10',
      '2026-11',
      '2026-12',
      '2027-01',
      '2027-02',
    ]) {
      expect(monthExpense(restored, month)).toBe(100_000);
    }
  });

  it('vade farkını ödenmiş taksitlerle birlikte kart, rapor ve bakiyeye taşır', async () => {
    const { db } = createTestDatabase();
    const card = await setupCard(db);
    const purchase = await createPurchase(db, card.id, { interestMinor: 30_000 });

    await softDeleteTransaction(db, purchase.id, today, 'refund');

    const refunded = await loadLedger(db);
    expect(cardSummary(refunded, card.id)).toMatchObject({
      availableLimitMinor: 1_790_000,
    });
    expect(monthExpense(refunded, '2026-09')).toBe(105_000);
    expect(monthExpense(refunded, '2026-10')).toBe(105_000);
    expect(cardBalance(refunded, card)).toBe(-210_000);
  });

  it('kuruş artığını ilk taksitte koruyarak iade eder', async () => {
    const { db } = createTestDatabase();
    const card = await setupCard(db);
    const purchase = await createPurchase(db, card.id, { amountMinor: 700_005, count: 7 });

    await softDeleteTransaction(db, purchase.id, today, 'refund');

    const refunded = await loadLedger(db);
    expect(cardSummary(refunded, card.id)).toMatchObject({
      availableLimitMinor: 1_799_995,
    });
    expect(monthExpense(refunded, '2026-09')).toBe(100_005);
    expect(monthExpense(refunded, '2026-10')).toBe(100_000);
    expect(cardBalance(refunded, card)).toBe(-200_005);
  });

  it('ödenmiş taksidi olmayan taksitli işlemde ters kayıt oluşturmaz ve görünmez', async () => {
    const { db, sqlite } = createTestDatabase();
    const card = await setupCard(db);
    // 16 Ekim alışverişi, kesim 15 → ilk taksit 15 Kasım; 20 Ekim'de ödenmiş yok.
    const purchase = await createPurchase(db, card.id, {
      amountMinor: 300_000,
      count: 3,
      date: new Date(2026, 9, 16),
    });

    expect(await getPaidInstallmentInfo(db, purchase.id, today)).toEqual({
      count: 3,
      paidCount: 0,
    });

    await softDeleteTransaction(db, purchase.id, today);

    const erased = await loadLedger(db);
    const reversals = sqlite
      .prepare('SELECT COUNT(*) AS count FROM installment_items WHERE amount_minor < 0')
      .get() as { count: number };
    expect(reversals.count).toBe(0);
    expect(cardSummary(erased, card.id)).toMatchObject({
      currentPeriodMinor: 0,
      nextPeriodMinor: 0,
      availableLimitMinor: 2_000_000,
    });
    expect(cardBalance(erased, card)).toBe(0);
    expect(monthExpense(erased, '2026-10')).toBe(0);
  });

  it('yedek alıp geri yükleyince iade edilmiş işlemin bakiyesi ve raporu aynı kalır', async () => {
    const { db } = createTestDatabase();
    const card = await setupCard(db);
    const purchase = await createPurchase(db, card.id);
    await softDeleteTransaction(db, purchase.id, today, 'refund');

    const before = await loadLedger(db);
    const beforeSummary = cardSummary(before, card.id);

    const backup: BackupData = {
      accounts: before.accounts,
      categories: [],
      transactions: before.allTransactions,
      transactionSplits: [],
      installmentPlans: before.plans,
      installmentItems: before.items,
      recurringRules: [],
    };
    const snapshot = parseBackup(JSON.stringify(serializeBackup(backup)));

    // Geri yükleme ekranının yaptığı gibi ayrı bir veritabanına yaz.
    const { db: restoredDb } = createTestDatabase();
    await restoredDb.insert(accountsTable).values(snapshot.accounts.map(accountInsertFromBackup));
    await restoredDb.insert(transactionsTable).values(
      snapshot.transactions.map((row) => ({
        id: row.id,
        type: row.type,
        accountId: row.accountId,
        toAccountId: row.toAccountId,
        amountMinor: row.amountMinor,
        categoryId: row.categoryId,
        date: new Date(row.date),
        note: row.note,
        debtKind: row.debtKind ?? null,
        installmentPlanId: row.installmentPlanId,
        currency: row.currency,
        createdAt: new Date(row.createdAt),
        updatedAt: new Date(row.updatedAt),
        deletedAt: row.deletedAt ? new Date(row.deletedAt) : null,
      })),
    );
    await restoredDb.insert(plansTable).values(
      snapshot.installmentPlans.map(installmentPlanInsertFromBackup),
    );
    await restoredDb.insert(itemsTable).values(
      snapshot.installmentItems.map((row) => ({
        id: row.id,
        planId: row.planId,
        seq: row.seq,
        amountMinor: row.amountMinor,
        interestMinor: row.interestMinor,
        statementDate: new Date(row.statementDate),
        currency: row.currency,
        createdAt: new Date(row.createdAt),
        updatedAt: new Date(row.updatedAt),
        deletedAt: row.deletedAt ? new Date(row.deletedAt) : null,
      })),
    );

    const restored = await loadLedger(restoredDb);
    const [restoredCard] = await restoredDb
      .select()
      .from(accountsTable)
      .where(eq(accountsTable.id, card.id));

    expect(cardSummary(restored, card.id)).toEqual(beforeSummary);
    expect(cardBalance(restored, restoredCard)).toBe(cardBalance(before, card));
    expect(monthExpense(restored, '2026-09')).toBe(monthExpense(before, '2026-09'));
    expect(monthExpense(restored, '2026-11')).toBe(0);
  });
});
