import { eq, isNull } from 'drizzle-orm';

import {
  accounts as accountsTable,
  installmentItems as itemsTable,
  installmentPlans as plansTable,
  transactions as transactionsTable,
} from '../../schema';
import { cardStatementSummary } from '../../../domain/cardStatement';
import { computeBalance } from '../../../domain/balance';
import { activeCardInstallmentPlanIds } from '../../../domain/refundedInstallments';
import { createAccount, trashAccount } from '../accounts';
import {
  createTransaction,
  listTransactions,
  purgeTransaction,
  restoreTransaction,
  softDeleteTransaction,
} from '../transactions';
import { createTestDatabase, rawDeletedAt, rowCount, timestamp } from '../testing/inMemoryDb';

const today = new Date(2026, 0, 20);

async function cardSummary(db: import('../../client').AppDatabase, accountId: string) {
  const [account] = await db.select().from(accountsTable).where(eq(accountsTable.id, accountId));
  const allEntries = await db.select().from(transactionsTable);
  const entries = allEntries.filter((entry) => !entry.deletedAt);
  const plans = await db.select().from(plansTable).where(isNull(plansTable.deletedAt));
  const items = await db.select().from(itemsTable).where(isNull(itemsTable.deletedAt));
  const included = activeCardInstallmentPlanIds(allEntries, plans);
  const planIds = new Set(
    plans
      .filter((plan) => plan.accountId === accountId && included.has(plan.id))
      .map((plan) => plan.id),
  );

  return cardStatementSummary({
    statementDay: account.statementDay!,
    limitMinor: account.creditLimitMinor!,
    today,
    expenses: entries
      .filter(
        (entry) => entry.type === 'expense' && entry.accountId === accountId && !entry.installmentPlanId,
      )
      .map((entry) => ({ ...entry, type: 'expense' as const })),
    installmentItems: items.filter((item) => planIds.has(item.planId)),
    payments: entries
      .filter((entry) => entry.type === 'transfer' && entry.toAccountId === accountId)
      .map((entry) => ({ date: entry.date, amountMinor: entry.amountMinor })),
  });
}

describe('restoreTransaction', () => {
  it('tek işlemi geri alır ve bakiyeyi eski değerine döndürür', async () => {
    const { db, sqlite } = createTestDatabase();
    const account = await createAccount(db, { name: 'Nakit', type: 'cash', openingBalanceMinor: 10000 });
    const transaction = await createTransaction(db, {
      type: 'expense',
      accountId: account.id,
      amountMinor: 4000,
    });
    const before = computeBalance(account.openingBalanceMinor, await listTransactions(db), account.id);

    await softDeleteTransaction(db, transaction.id, today);
    expect(await listTransactions(db)).toHaveLength(0);
    await restoreTransaction(db, transaction.id);

    expect(rawDeletedAt(sqlite, 'transactions', transaction.id)).toBeNull();
    expect(computeBalance(account.openingBalanceMinor, await listTransactions(db), account.id)).toBe(before);
  });

  it('hesabı silinmiş işlemi geri almaz', async () => {
    const { db } = createTestDatabase();
    const account = await createAccount(db, { name: 'Bonus', type: 'bank' });
    const transaction = await createTransaction(db, {
      type: 'expense',
      accountId: account.id,
      amountMinor: 1000,
    });
    await trashAccount(db, account.id, today);

    await expect(restoreTransaction(db, transaction.id)).rejects.toThrow('Önce hesabı geri alın.');
  });

  it('taksitli işlemi geri alınca ters kayıtları kaldırır ve kart özeti ilk hâline döner', async () => {
    const { db, sqlite } = createTestDatabase();
    const card = await createAccount(db, {
      name: 'Bonus',
      type: 'credit_card',
      statementDay: 15,
      dueDay: 25,
      creditLimitMinor: 500000,
    });
    const transaction = await createTransaction(db, {
      type: 'expense',
      accountId: card.id,
      amountMinor: 90000,
      date: new Date(2026, 0, 10),
      installment: { count: 3, interestMinor: 6000 },
    });
    const before = await cardSummary(db, card.id);

    await softDeleteTransaction(db, transaction.id, today, 'refund');
    expect(await cardSummary(db, card.id)).not.toEqual(before);

    await restoreTransaction(db, transaction.id);

    expect(await cardSummary(db, card.id)).toEqual(before);
    const positiveItems = sqlite
      .prepare('SELECT id, deleted_at FROM installment_items WHERE amount_minor > 0')
      .all() as Array<{ id: string; deleted_at: number | null }>;
    const reversals = sqlite
      .prepare('SELECT id, deleted_at FROM installment_items WHERE amount_minor < 0')
      .all() as Array<{ id: string; deleted_at: number | null }>;
    expect(positiveItems).toHaveLength(3);
    expect(positiveItems.every((item) => item.deleted_at === null)).toBe(true);
    expect(reversals).toHaveLength(2);
    expect(reversals.every((item) => item.deleted_at === timestamp(today))).toBe(true);
  });
});

describe('purgeTransaction', () => {
  it('yalnız silinmiş işlemi kalıcı siler, split ve taksit kayıtlarını da temizler', async () => {
    const { db, sqlite } = createTestDatabase();
    const card = await createAccount(db, {
      name: 'Bonus',
      type: 'credit_card',
      statementDay: 15,
      dueDay: 25,
      creditLimitMinor: 500000,
    });
    const split = await createTransaction(db, {
      type: 'expense',
      accountId: card.id,
      amountMinor: 5000,
      splits: [{ categoryId: 'market', amountMinor: 5000 }],
    });
    const installment = await createTransaction(db, {
      type: 'expense',
      accountId: card.id,
      amountMinor: 90000,
      date: new Date(2026, 0, 10),
      installment: { count: 3, interestMinor: 3000 },
    });

    await expect(purgeTransaction(db, split.id)).rejects.toThrow(/silinmiş/);

    await softDeleteTransaction(db, split.id, today);
    await softDeleteTransaction(db, installment.id, today);
    await purgeTransaction(db, split.id);
    await purgeTransaction(db, installment.id);

    expect(rowCount(sqlite, 'accounts')).toBe(1);
    expect(rowCount(sqlite, 'transactions')).toBe(0);
    expect(rowCount(sqlite, 'transaction_splits')).toBe(0);
    expect(rowCount(sqlite, 'installment_plans')).toBe(0);
    expect(rowCount(sqlite, 'installment_items')).toBe(0);
  });
});
