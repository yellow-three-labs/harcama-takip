import { format } from 'date-fns';

import type { AppDatabase } from '../../client';
import {
  accounts,
  installmentItems,
  installmentPlans,
  transactionSplits,
  transactions,
} from '../../schema';
import { transactionInputSchema, updateTransaction, type TransactionInput } from '../transactions';

const transactionId = 'islem-1';
const accountId = 'card-1';
const now = new Date(2026, 0, 15);

const accountRow = {
  id: accountId,
  name: 'Kredi kartı',
  type: 'credit_card',
  statementDay: 20,
  deletedAt: null,
};

const transactionRow = {
  id: transactionId,
  type: 'expense',
  accountId,
  toAccountId: null,
  amountMinor: 100000,
  categoryId: 'cat-1',
  date: new Date(2026, 0, 10),
  note: 'eski not',
  installmentPlanId: null as string | null,
  deletedAt: null,
};

const planRow = {
  id: 'plan-1',
  accountId,
  totalMinor: 100000,
  count: 3,
  interestMinor: 6000,
  firstStatementDate: new Date(2026, 0, 20),
  deletedAt: null,
};

const baseInput: TransactionInput = {
  type: 'expense',
  accountId,
  amountMinor: 100000,
  categoryId: 'cat-1',
  date: new Date(2026, 0, 10),
  note: 'eski not',
};

type FakeOptions = {
  transaction?: typeof transactionRow | null;
  plan?: typeof planRow | null;
  account?: typeof accountRow | null;
  difference?: number;
};

function fakeDb(options: FakeOptions = {}) {
  const transaction = options.transaction === undefined ? transactionRow : options.transaction;
  const plan = options.plan === undefined ? planRow : options.plan;
  const account = options.account === undefined ? accountRow : options.account;
  const inserted: Array<{ table: unknown; rows: Record<string, unknown>[] }> = [];
  const updated: Array<{ table: unknown; values: Record<string, unknown> }> = [];
  const ops: string[] = [];
  const getFirstSync = jest.fn(() => ({ difference: options.difference ?? 0 }));

  const db = {
    $client: {
      getFirstSync,
      withTransactionAsync: jest.fn(async (callback: () => Promise<void>) => {
        ops.push('transaction');
        await callback();
      }),
    },
    select: jest.fn(() => ({
      from: jest.fn((table: unknown) => ({
        where: jest.fn(async () => {
          if (table === transactions) return transaction ? [transaction] : [];
          if (table === accounts) return account ? [account] : [];
          if (table === installmentPlans) return plan ? [plan] : [];
          return [];
        }),
      })),
    })),
    insert: jest.fn((table: unknown) => ({
      values: jest.fn(async (rows: unknown) => {
        ops.push(table === transactionSplits ? 'splits-insert' : 'installment-insert');
        inserted.push({
          table,
          rows: (Array.isArray(rows) ? rows : [rows]) as Record<string, unknown>[],
        });
      }),
    })),
    update: jest.fn((table: unknown) => ({
      set: jest.fn((values: unknown) => ({
        where: jest.fn(async () => {
          if (table === transactionSplits) ops.push('splits-delete');
          if (table === installmentPlans) ops.push('plan-delete');
          if (table === installmentItems) ops.push('items-delete');
          updated.push({ table, values: values as Record<string, unknown> });
        }),
      })),
    })),
  } as unknown as AppDatabase;

  return { db, inserted, updated, ops, getFirstSync };
}

function updatesFor(table: unknown, updated: ReturnType<typeof fakeDb>['updated']) {
  return updated.filter((entry) => entry.table === table).map((entry) => entry.values);
}

function insertedFor(table: unknown, inserted: ReturnType<typeof fakeDb>['inserted']) {
  return inserted.filter((entry) => entry.table === table).flatMap((entry) => entry.rows);
}

describe('updateTransaction — repository', () => {
  it('tutarı günceller ve updated_at değerini şimdi yapar', async () => {
    const { db, updated, ops } = fakeDb();

    await updateTransaction(db, transactionId, { ...baseInput, amountMinor: 150000 }, now);

    const rows = updatesFor(transactions, updated);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ amountMinor: 150000, updatedAt: now });
    expect(ops.filter((op) => op === 'transaction')).toHaveLength(1);
  });

  it('eski split satırlarını yumuşak silip yenilerini ekler ve toplamı doğrular', async () => {
    const { db, inserted, updated, ops, getFirstSync } = fakeDb();

    await updateTransaction(
      db,
      transactionId,
      {
        ...baseInput,
        splits: [
          { amountMinor: 60000, categoryId: 'cat-2', note: 'ilk' },
          { amountMinor: 40000, categoryId: null, note: null },
        ],
      },
      now,
    );

    expect(updatesFor(transactionSplits, updated)).toEqual([{ deletedAt: now }]);
    const rows = insertedFor(transactionSplits, inserted);
    expect(rows.map((row) => row.amountMinor)).toEqual([60000, 40000]);
    expect(rows[0]).toMatchObject({ categoryId: 'cat-2', note: 'ilk' });
    expect(getFirstSync).toHaveBeenCalledTimes(1);
    // Silinmiş satırlar trigger toplamına girmeden yeni satırlar eklenir.
    expect(ops.indexOf('splits-delete')).toBeLessThan(ops.indexOf('splits-insert'));
  });

  it('taksit sayısı değişince eski planı/kalemleri siler, yeni planı baştan kurar', async () => {
    const { db, inserted, updated } = fakeDb({
      transaction: { ...transactionRow, installmentPlanId: 'plan-1' },
    });

    await updateTransaction(
      db,
      transactionId,
      { ...baseInput, installment: { count: 5, interestMinor: 6000 } },
      now,
    );

    expect(updatesFor(installmentPlans, updated)).toEqual([{ deletedAt: now }]);
    expect(updatesFor(installmentItems, updated)).toEqual([{ deletedAt: now }]);

    const plans = insertedFor(installmentPlans, inserted);
    expect(plans).toHaveLength(1);
    expect(plans[0]).toMatchObject({ totalMinor: 100000, count: 5, interestMinor: 6000 });

    const items = insertedFor(installmentItems, inserted);
    expect(items).toHaveLength(5);
    expect(
      items.reduce((total, item) => total + Number(item.amountMinor), 0),
    ).toBe(100000);
    expect(updatesFor(transactions, updated).some((row) => row.installmentPlanId === plans[0].id)).toBe(
      true,
    );
    expect(format(items[0].statementDate as Date, 'yyyy-MM-dd')).toBe('2026-01-20');
  });

  it('taksit kapatılınca planı/kalemleri yumuşak siler ve plan bağını kaldırır', async () => {
    const { db, inserted, updated } = fakeDb({
      transaction: { ...transactionRow, installmentPlanId: 'plan-1' },
    });

    await updateTransaction(db, transactionId, { ...baseInput, installment: null }, now);

    expect(updatesFor(installmentPlans, updated)).toEqual([{ deletedAt: now }]);
    expect(updatesFor(installmentItems, updated)).toEqual([{ deletedAt: now }]);
    expect(inserted).toHaveLength(0);
    expect(updatesFor(transactions, updated).some((row) => row.installmentPlanId === null)).toBe(true);
  });

  it('taksit alanları değişmediyse plana dokunmaz', async () => {
    const { db, inserted, updated } = fakeDb({
      transaction: { ...transactionRow, installmentPlanId: 'plan-1' },
    });

    await updateTransaction(
      db,
      transactionId,
      { ...baseInput, note: 'yeni not', installment: { count: 3, interestMinor: 6000 } },
      now,
    );

    expect(updatesFor(installmentPlans, updated)).toHaveLength(0);
    expect(updatesFor(installmentItems, updated)).toHaveLength(0);
    expect(insertedFor(installmentItems, inserted)).toHaveLength(0);
    expect(updatesFor(transactions, updated).some((row) => 'installmentPlanId' in row)).toBe(false);
  });

  it('tür değişince kategori ve split alanlarını temizler', async () => {
    const { db, inserted, updated } = fakeDb({
      transaction: { ...transactionRow, categoryId: 'cat-1' },
    });

    await updateTransaction(
      db,
      transactionId,
      {
        ...baseInput,
        type: 'transfer',
        toAccountId: 'bank-1',
        categoryId: 'cat-1',
        splits: [{ amountMinor: 100000 }],
      },
      now,
    );

    const rows = updatesFor(transactions, updated);
    expect(rows[0]).toMatchObject({ type: 'transfer', toAccountId: 'bank-1', categoryId: null });
    expect(updatesFor(transactionSplits, updated)).toEqual([{ deletedAt: now }]);
    expect(insertedFor(transactionSplits, inserted)).toHaveLength(0);
  });

  it('geçersiz girdide hiçbir yazma işlemi yapmaz', async () => {
    const { db, inserted, updated } = fakeDb();

    await expect(
      updateTransaction(
        db,
        transactionId,
        { ...baseInput, type: 'transfer', toAccountId: null },
        now,
      ),
    ).rejects.toThrow(/hedef hesap/);

    expect(db.$client.withTransactionAsync).not.toHaveBeenCalled();
    expect(inserted).toHaveLength(0);
    expect(updated).toHaveLength(0);
  });

  it('alt kalem toplamı tutara eşit değilse yazmadan hata verir', async () => {
    const { db, inserted, updated } = fakeDb();

    await expect(
      updateTransaction(
        db,
        transactionId,
        { ...baseInput, splits: [{ amountMinor: 99000 }] },
        now,
      ),
    ).rejects.toThrow(/Alt kalemlerin toplamı/);
    expect(inserted).toHaveLength(0);
    expect(updated).toHaveLength(0);
  });

  it('veritabanındaki alt kalem toplamı tutarla uyuşmuyorsa hata verir', async () => {
    const { db, getFirstSync } = fakeDb({ difference: 1000 });

    await expect(
      updateTransaction(db, transactionId, { ...baseInput, splits: [{ amountMinor: 100000 }] }, now),
    ).rejects.toThrow(/Alt kalemlerin toplamı/);
    expect(getFirstSync).toHaveBeenCalledTimes(1);
  });

  it('installment alanı gönderilmediğinde aktif plana dokunmaz', async () => {
    const { db, inserted, updated } = fakeDb({
      transaction: { ...transactionRow, installmentPlanId: 'plan-1' },
    });

    await updateTransaction(db, transactionId, { ...baseInput, note: 'yeni not' }, now);

    expect(updatesFor(installmentPlans, updated)).toHaveLength(0);
    expect(updatesFor(installmentItems, updated)).toHaveLength(0);
    expect(inserted).toHaveLength(0);
    expect(updatesFor(transactions, updated).some((row) => 'installmentPlanId' in row)).toBe(false);
  });

  it('installment: null gönderildiğinde aktif planı bilinçli olarak kapatır', async () => {
    const { db, inserted, updated } = fakeDb({
      transaction: { ...transactionRow, installmentPlanId: 'plan-1' },
    });

    await updateTransaction(db, transactionId, { ...baseInput, installment: null }, now);

    expect(updatesFor(installmentPlans, updated)).toEqual([{ deletedAt: now }]);
    expect(updatesFor(installmentItems, updated)).toEqual([{ deletedAt: now }]);
    expect(inserted).toHaveLength(0);
    expect(updatesFor(transactions, updated).some((row) => row.installmentPlanId === null)).toBe(true);
  });
});

describe('transactionInputSchema — taksit alanının üç hâli', () => {
  it('alan yoksa ayrım korunur, null kapatma, nesne yeni/koruma isteğidir', () => {
    const omitted = transactionInputSchema.parse(baseInput);
    expect(Object.prototype.hasOwnProperty.call(omitted, 'installment')).toBe(false);

    const explicitUndefined = transactionInputSchema.parse({ ...baseInput, installment: undefined });
    expect(Object.prototype.hasOwnProperty.call(explicitUndefined, 'installment')).toBe(true);
    expect(explicitUndefined.installment).toBeUndefined();

    expect(transactionInputSchema.parse({ ...baseInput, installment: null }).installment).toBeNull();
    expect(transactionInputSchema.parse({ ...baseInput, installment: { count: 3 } }).installment).toEqual(
      { count: 3, interestMinor: 0 },
    );
  });
});
