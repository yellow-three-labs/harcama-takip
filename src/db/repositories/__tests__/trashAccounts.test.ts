import { isNull } from 'drizzle-orm';

import { transactionSplits as splitsTable } from '../../schema';
import { computeBalance } from '../../../domain/balance';
import { categoryBreakdown, monthlyTotals } from '../../../domain/reports';
import {
  createAccount,
  purgeAccount,
  purgeAll,
  restoreAccount,
  trashAccount,
} from '../accounts';
import { createTransaction, listTransactions, softDeleteTransaction } from '../transactions';
import {
  createTestDatabase,
  rawDeletedAt,
  rawIds,
  rowCount,
  timestamp,
} from '../testing/inMemoryDb';

const deletedAt = new Date(2026, 0, 20);
const earlier = new Date(2026, 0, 12);

describe('trashAccount', () => {
  it('hesabı ve tüm işlemlerini aynı zaman damgasıyla yumuşak siler', async () => {
    const { db, sqlite } = createTestDatabase();
    const account = await createAccount(db, { name: 'Bonus', type: 'bank', openingBalanceMinor: 10000 });
    const first = await createTransaction(db, {
      type: 'expense',
      accountId: account.id,
      amountMinor: 6000,
      categoryId: 'market',
      date: new Date(2026, 0, 10),
      splits: [{ categoryId: 'market', amountMinor: 6000 }],
    });
    const second = await createTransaction(db, {
      type: 'income',
      accountId: account.id,
      amountMinor: 3000,
      date: new Date(2026, 0, 11),
    });

    await trashAccount(db, account.id, deletedAt);

    expect(rawDeletedAt(sqlite, 'accounts', account.id)).toBe(timestamp(deletedAt));
    expect(rawDeletedAt(sqlite, 'transactions', first.id)).toBe(timestamp(deletedAt));
    expect(rawDeletedAt(sqlite, 'transactions', second.id)).toBe(timestamp(deletedAt));
  });

  it('transferlerin karşı hesabını da siler, aktif bakiyeler artık saymaz', async () => {
    const { db, sqlite } = createTestDatabase();
    const source = await createAccount(db, { name: 'Banka', type: 'bank', openingBalanceMinor: 20000 });
    const target = await createAccount(db, { name: 'Cüzdan', type: 'cash', openingBalanceMinor: 5000 });
    const transfer = await createTransaction(db, {
      type: 'transfer',
      accountId: source.id,
      toAccountId: target.id,
      amountMinor: 8000,
      date: new Date(2026, 0, 10),
    });

    expect(computeBalance(target.openingBalanceMinor, await listTransactions(db), target.id)).toBe(13000);

    await trashAccount(db, source.id, deletedAt);

    expect(computeBalance(target.openingBalanceMinor, await listTransactions(db), target.id)).toBe(5000);
    expect(rawDeletedAt(sqlite, 'transactions', transfer.id)).toBe(timestamp(deletedAt));
  });

  it('taksit planına ve split satırlarına dokunmaz', async () => {
    const { db, sqlite } = createTestDatabase();
    const bank = await createAccount(db, { name: 'Banka', type: 'bank' });
    const splitTxn = await createTransaction(db, {
      type: 'expense',
      accountId: bank.id,
      amountMinor: 5000,
      splits: [{ categoryId: 'market', amountMinor: 5000 }],
    });
    const card = await createAccount(db, {
      name: 'Kart',
      type: 'credit_card',
      statementDay: 15,
      dueDay: 25,
      creditLimitMinor: 500000,
    });
    const installment = await createTransaction(db, {
      type: 'expense',
      accountId: card.id,
      amountMinor: 90000,
      date: new Date(2026, 0, 10),
      installment: { count: 3, interestMinor: 3000 },
    });

    await trashAccount(db, bank.id, deletedAt);
    await trashAccount(db, card.id, deletedAt);

    const splitIds = rawIds(sqlite, 'transaction_splits');
    const planIds = rawIds(sqlite, 'installment_plans');
    const itemIds = rawIds(sqlite, 'installment_items');
    expect(splitIds).toHaveLength(1);
    expect(planIds).toHaveLength(1);
    expect(itemIds).toHaveLength(3);
    expect(splitIds.every((id) => rawDeletedAt(sqlite, 'transaction_splits', id) === null)).toBe(true);
    expect(planIds.every((id) => rawDeletedAt(sqlite, 'installment_plans', id) === null)).toBe(true);
    expect(itemIds.every((id) => rawDeletedAt(sqlite, 'installment_items', id) === null)).toBe(true);
    expect(rawDeletedAt(sqlite, 'transactions', splitTxn.id)).toBe(timestamp(deletedAt));
    expect(rawDeletedAt(sqlite, 'transactions', installment.id)).toBe(timestamp(deletedAt));
  });
});

describe('restoreAccount', () => {
  it('silmeden önceki bakiye ve rapor değerlerini birebir geri getirir', async () => {
    const { db, sqlite } = createTestDatabase();
    const account = await createAccount(db, {
      name: 'Bonus',
      type: 'bank',
      openingBalanceMinor: 100000,
    });
    await createTransaction(db, {
      type: 'income',
      accountId: account.id,
      amountMinor: 30000,
      date: new Date(2026, 0, 5),
    });
    await createTransaction(db, {
      type: 'expense',
      accountId: account.id,
      amountMinor: 12000,
      categoryId: 'market',
      date: new Date(2026, 0, 10),
      splits: [{ categoryId: 'market', amountMinor: 12000 }],
    });

    const snapshot = async () => {
      const entries = await listTransactions(db);
      const splits = await db.select().from(splitsTable).where(isNull(splitsTable.deletedAt));
      return {
        balance: computeBalance(account.openingBalanceMinor, entries, account.id),
        monthly: monthlyTotals(entries, '2026-01'),
        breakdown: categoryBreakdown(entries, splits, '2026-01'),
        count: entries.length,
      };
    };

    const before = await snapshot();
    await trashAccount(db, account.id, deletedAt);
    expect(await snapshot()).toEqual({
      balance: 100000,
      monthly: { incomeMinor: 0, expenseMinor: 0 },
      breakdown: [],
      count: 0,
    });

    await restoreAccount(db, account.id);
    expect(await snapshot()).toEqual(before);
    expect(rawDeletedAt(sqlite, 'accounts', account.id)).toBeNull();
  });

  it('yalnız hesapla aynı damgada silinen işlemleri geri alır', async () => {
    const { db, sqlite } = createTestDatabase();
    const account = await createAccount(db, { name: 'Bonus', type: 'bank' });
    const individual = await createTransaction(db, {
      type: 'expense',
      accountId: account.id,
      amountMinor: 1000,
    });
    const withAccount = await createTransaction(db, {
      type: 'expense',
      accountId: account.id,
      amountMinor: 2000,
    });

    await softDeleteTransaction(db, individual.id, earlier);
    await trashAccount(db, account.id, deletedAt);
    await restoreAccount(db, account.id);

    expect(rawDeletedAt(sqlite, 'transactions', individual.id)).toBe(timestamp(earlier));
    expect(rawDeletedAt(sqlite, 'transactions', withAccount.id)).toBeNull();
    expect(rawDeletedAt(sqlite, 'accounts', account.id)).toBeNull();
  });
});

describe('purgeAccount', () => {
  it('yalnız yumuşak silinmiş hesabı kalıcı siler ve tüm bağlı kayıtları temizler', async () => {
    const { db, sqlite } = createTestDatabase();
    const account = await createAccount(db, {
      name: 'Kart',
      type: 'credit_card',
      statementDay: 15,
      dueDay: 25,
      creditLimitMinor: 500000,
    });
    await createTransaction(db, {
      type: 'expense',
      accountId: account.id,
      amountMinor: 5000,
      splits: [{ categoryId: 'market', amountMinor: 5000 }],
    });
    await createTransaction(db, {
      type: 'expense',
      accountId: account.id,
      amountMinor: 90000,
      date: new Date(2026, 0, 10),
      installment: { count: 3, interestMinor: 3000 },
    });

    await expect(purgeAccount(db, account.id)).rejects.toThrow(/silinmiş/);
    await trashAccount(db, account.id, deletedAt);
    await purgeAccount(db, account.id);

    expect(rowCount(sqlite, 'accounts')).toBe(0);
    expect(rowCount(sqlite, 'transactions')).toBe(0);
    expect(rowCount(sqlite, 'transaction_splits')).toBe(0);
    expect(rowCount(sqlite, 'installment_plans')).toBe(0);
    expect(rowCount(sqlite, 'installment_items')).toBe(0);
  });
});

describe('purgeAll', () => {
  it('Silinenler boşsa hiçbir kaydı değiştirmez', async () => {
    const { db, sqlite } = createTestDatabase();
    const account = await createAccount(db, { name: 'Aktif', type: 'bank' });
    await createTransaction(db, { type: 'income', accountId: account.id, amountMinor: 1000 });

    await expect(purgeAll(db)).resolves.toBeUndefined();
    expect(rowCount(sqlite, 'accounts')).toBe(1);
    expect(rowCount(sqlite, 'transactions')).toBe(1);
  });

  it('Silinenlerdeki hesapları ve tekil işlemleri siler, aktif kayıtları korur', async () => {
    const { db, sqlite } = createTestDatabase();
    const trashed = await createAccount(db, { name: 'Silinen', type: 'bank' });
    const trashedTxn = await createTransaction(db, {
      type: 'expense',
      accountId: trashed.id,
      amountMinor: 3000,
    });
    const active = await createAccount(db, { name: 'Aktif', type: 'bank' });
    const activeTxn = await createTransaction(db, {
      type: 'income',
      accountId: active.id,
      amountMinor: 5000,
    });
    const single = await createTransaction(db, {
      type: 'expense',
      accountId: active.id,
      amountMinor: 1000,
    });

    await trashAccount(db, trashed.id, deletedAt);
    await softDeleteTransaction(db, single.id, earlier);
    await purgeAll(db);

    expect(rawIds(sqlite, 'accounts')).toEqual([active.id]);
    expect(rawIds(sqlite, 'transactions')).toEqual([activeTxn.id]);
    expect(rawIds(sqlite, 'transactions')).not.toContain(trashedTxn.id);
    expect(rawIds(sqlite, 'transactions')).not.toContain(single.id);
  });
});
