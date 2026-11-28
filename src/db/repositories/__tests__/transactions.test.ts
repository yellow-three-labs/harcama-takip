import { format } from 'date-fns';

import type { AppDatabase } from '../../client';
import { installmentItems } from '../../schema';
import { createTransaction, transactionInputSchema, type TransactionInput } from '../transactions';

const baseAccount = {
  id: 'card-1',
  name: 'Kredi kartı',
  type: 'credit_card',
  statementDay: 20,
  deletedAt: null,
};

function fakeDb(account: typeof baseAccount | null = baseAccount) {
  const inserted: Array<{ table: unknown; rows: unknown[] }> = [];
  const db = {
    $client: {
      withTransactionAsync: async (callback: () => Promise<void>) => callback(),
    },
    select: jest.fn(() => ({
      from: jest.fn(() => ({
        where: jest.fn(async () => (account ? [account] : [])),
      })),
    })),
    insert: jest.fn((table: unknown) => ({
      values: jest.fn(async (rows: unknown) => {
        inserted.push({ table, rows: Array.isArray(rows) ? rows : [rows] });
      }),
    })),
    update: jest.fn(() => ({
      set: jest.fn(() => ({ where: jest.fn(async () => undefined) })),
    })),
  } as unknown as AppDatabase;
  return { db, inserted, insert: db.insert as jest.Mock };
}

const input: TransactionInput = {
  type: 'expense',
  accountId: baseAccount.id,
  amountMinor: 100000,
  date: new Date(2026, 0, 10),
  installment: { count: 3 },
};

describe('createTransaction — taksitli işlem', () => {
  it('kesim gününü hesaptan okur, girdideki kesim gününü dikkate almaz', async () => {
    const { db, inserted } = fakeDb();
    const withExtraStatementDay = { ...input, installment: { count: 3, statementDay: 1 } };

    await createTransaction(db, withExtraStatementDay as TransactionInput);

    const rows = inserted.find((entry) => entry.table === installmentItems)?.rows as Array<{
      statementDate: Date;
    }>;
    expect(rows).toHaveLength(3);
    expect(rows.map((row) => format(row.statementDate, 'yyyy-MM-dd'))).toEqual([
      '2026-01-20',
      '2026-02-20',
      '2026-03-20',
    ]);
  });

  it.each([
    [{ ...baseAccount, type: 'bank' }, /kredi kartı/],
    [{ ...baseAccount, statementDay: null }, /kesim günü/],
    [null, /hesap bulunamadı/],
  ])('geçersiz hesap için yazmadan Türkçe hata verir: %o', async (account, message) => {
    const { db, insert } = fakeDb(account as typeof baseAccount | null);

    await expect(createTransaction(db, input)).rejects.toThrow(message as RegExp);
    expect(insert).not.toHaveBeenCalled();
  });

  it('taksitli işlemi gelir veya transfer olarak kabul etmez', () => {
    expect(() =>
      transactionInputSchema.parse({ ...input, type: 'income' }),
    ).toThrow(/yalnızca gider/);
    expect(() =>
      transactionInputSchema.parse({ ...input, type: 'transfer', toAccountId: 'other' }),
    ).toThrow(/yalnızca gider/);
  });
});
