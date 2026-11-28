import type { AppDatabase } from '../../client';
import { accountInputSchema, archiveAccount, unarchiveAccount } from '../accounts';

describe('accountInputSchema — kredi kartı alanları', () => {
  it('kredi kartı için kesim günü, son ödeme günü ve limit zorunludur', () => {
    const result = accountInputSchema.safeParse({ name: 'Kart', type: 'credit_card' });
    expect(result.success).toBe(false);
    if (!result.success) {
      const messages = result.error.issues.map((issue) => issue.message);
      expect(messages).toEqual(
        expect.arrayContaining(['Kesim günü zorunludur', 'Son ödeme günü zorunludur', 'Kredi limiti zorunludur']),
      );
    }
  });

  it('geçerli kredi kartını kabul eder', () => {
    expect(
      accountInputSchema.parse({
        name: 'Kart',
        type: 'credit_card',
        statementDay: 31,
        dueDay: 10,
        creditLimitMinor: 5000000,
      }),
    ).toMatchObject({ statementDay: 31, dueDay: 10, creditLimitMinor: 5000000 });
  });

  it('nakit ve banka hesabında kart alanları istenmez', () => {
    expect(accountInputSchema.parse({ name: 'Cüzdan', type: 'cash' })).toMatchObject({
      statementDay: null,
      dueDay: null,
      creditLimitMinor: null,
    });
  });

  it('gün ve limit sınırlarını reddeder', () => {
    expect(() =>
      accountInputSchema.parse({
        name: 'Kart',
        type: 'credit_card',
        statementDay: 32,
        dueDay: 0,
        creditLimitMinor: -1,
      }),
    ).toThrow();
  });
});

describe('archiveAccount', () => {
  it('işlem varlığında hesabı silmek yerine arşivler', async () => {
    const update = jest.fn(() => ({
      set: jest.fn((values: unknown) => ({
        where: jest.fn(async () => {
          expect(values).toMatchObject({ archived: true });
        }),
      })),
    }));
    const db = { update } as unknown as AppDatabase;
    await archiveAccount(db, 'hesap-1');
    expect(update).toHaveBeenCalledTimes(1);
  });
});

describe('unarchiveAccount', () => {
  it('arşivlenmiş hesabı tekrar aktif listeye alır', async () => {
    const where = jest.fn(async () => undefined);
    const set = jest.fn(() => ({ where }));
    const update = jest.fn(() => ({ set }));
    const db = { update } as unknown as AppDatabase;

    await unarchiveAccount(db, 'hesap-1');

    expect(set).toHaveBeenCalledWith(expect.objectContaining({ archived: false }));
    expect(where).toHaveBeenCalledTimes(1);
  });
});
