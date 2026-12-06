import { format } from 'date-fns';

import type { AppDatabase } from '../../client';
import { installmentItems, installmentPlans, transactions } from '../../schema';
import {
  cancelInstallmentPlanForTransaction,
  softDeleteTransaction,
} from '../transactions';

const planId = 'plan-1';
const transactionId = 'islem-1';

const transactionRow = {
  id: transactionId,
  type: 'expense',
  accountId: 'card-1',
  amountMinor: 100000,
  installmentPlanId: planId,
  deletedAt: null,
};

const planRow = {
  id: planId,
  accountId: 'card-1',
  totalMinor: 100000,
  count: 3,
  interestMinor: 12000,
  firstStatementDate: new Date(2026, 0, 15),
};

const itemRows = [
  { seq: 1, amountMinor: 33334, interestMinor: 4000, statementDate: new Date(2026, 0, 15) },
  { seq: 2, amountMinor: 33333, interestMinor: 4000, statementDate: new Date(2026, 1, 15) },
  { seq: 3, amountMinor: 33333, interestMinor: 4000, statementDate: new Date(2026, 2, 15) },
];

function fakeDb() {
  const inserted: Array<{ table: unknown; rows: unknown[] }> = [];
  const updated: Array<{ table: unknown; values: unknown }> = [];
  const db = {
    $client: {
      withTransactionAsync: jest.fn(async (callback: () => Promise<void>) => callback()),
    },
    select: jest.fn((fields?: unknown) => ({
      from: jest.fn((table: unknown) => ({
        innerJoin: jest.fn(() => ({
          where: jest.fn(async () => []),
        })),
        where: jest.fn(async () => {
          if (table === transactions) return [transactionRow];
          if (table === installmentItems) return itemRows;
          return [planRow];
        }),
      })),
    })),
    insert: jest.fn((table: unknown) => ({
      values: jest.fn(async (rows: unknown) => {
        inserted.push({ table, rows: Array.isArray(rows) ? rows : [rows] });
      }),
    })),
    update: jest.fn((table: unknown) => ({
      set: jest.fn((values: unknown) => ({
        where: jest.fn(async () => {
          updated.push({ table, values });
        }),
      })),
    })),
  } as unknown as AppDatabase;
  return { db, inserted, updated };
}

describe('cancelInstallmentPlanForTransaction — repository', () => {
  it('geçmiş taksitlere dokunmadan kalan taksitler için ters kayıt yazar', async () => {
    const { db, inserted } = fakeDb();
    const today = new Date(2026, 0, 20);

    await cancelInstallmentPlanForTransaction(db, transactionId, today);

    const reversals = inserted
      .filter((entry) => entry.table === installmentItems)
      .flatMap((entry) => entry.rows) as Array<{
      seq: number;
      amountMinor: number;
      interestMinor: number;
      statementDate: Date;
    }>;
    expect(reversals.map((item) => item.seq)).toEqual([2, 3]);
    expect(reversals.map((item) => item.amountMinor)).toEqual([-33333, -33333]);
    expect(reversals.map((item) => item.interestMinor)).toEqual([-4000, -4000]);
    expect(reversals.map((item) => format(item.statementDate, 'yyyy-MM-dd'))).toEqual([
      '2026-02-15',
      '2026-03-15',
    ]);
    expect(reversals.every((item) => item.amountMinor < 0)).toBe(true);
  });

  it('iade modunda yumuşak silme ile iptali tek transaction içinde yapar', async () => {
    const { db, inserted, updated } = fakeDb();
    const today = new Date(2026, 0, 20);

    await softDeleteTransaction(db, transactionId, today, 'refund');

    expect(db.$client.withTransactionAsync).toHaveBeenCalledTimes(1);
    expect(inserted.some((entry) => entry.table === installmentItems)).toBe(true);
    expect(updated.some((entry) => entry.table === installmentPlans)).toBe(true);
    expect(updated.some((entry) => entry.table === transactions)).toBe(true);
  });

  it('tamamen sil modunda ters kayıt ve iade işareti üretmez', async () => {
    const { db, inserted, updated } = fakeDb();
    const today = new Date(2026, 0, 20);

    await softDeleteTransaction(db, transactionId, today, 'erase');

    expect(inserted).toHaveLength(0);
    expect(updated.some((entry) => entry.table === installmentPlans)).toBe(false);
    expect(updated.some((entry) => entry.table === transactions)).toBe(true);
  });

  it('taksitli olmayan işlemde ters kayıt üretmez', async () => {
    const { db, inserted } = fakeDb();
    jest.spyOn(db, 'select').mockImplementation(
      () =>
        ({
          from: () => ({
            innerJoin: () => ({ where: async () => [] }),
            where: async () => [{ ...transactionRow, installmentPlanId: null }],
          }),
        }) as never,
    );

    await cancelInstallmentPlanForTransaction(db, transactionId, new Date(2026, 0, 20));

    expect(inserted).toHaveLength(0);
  });
});
