import { computeAvailableCredit, computeBalance } from '../balance';
import type { BalanceEntry } from '../types';

const entry = (partial: Partial<BalanceEntry> & Pick<BalanceEntry, 'type' | 'amountMinor'>): BalanceEntry => ({
  accountId: 'hesap-1',
  ...partial,
});

describe('computeBalance', () => {
  it('bakiyeyi açılış + gelir − gider olarak türetir', () => {
    const transactions: BalanceEntry[] = [
      entry({ type: 'income', amountMinor: 50000 }),
      entry({ type: 'expense', amountMinor: 30000 }),
    ];
    expect(computeBalance(100000, transactions, 'hesap-1')).toBe(120000);
  });

  it('transfer kaynak hesapta düşer, hedef hesapta artar', () => {
    const transactions: BalanceEntry[] = [
      entry({ type: 'transfer', amountMinor: 20000, toAccountId: 'hesap-2' }),
    ];
    expect(computeBalance(100000, transactions, 'hesap-1')).toBe(80000);
    expect(computeBalance(50000, transactions, 'hesap-2')).toBe(70000);
  });

  it('ilgisiz hesapların işlemlerini yok sayar', () => {
    const transactions: BalanceEntry[] = [
      entry({ type: 'income', amountMinor: 99000, accountId: 'hesap-3' }),
      entry({ type: 'expense', amountMinor: 1000, accountId: 'hesap-4', toAccountId: 'hesap-5' }),
    ];
    expect(computeBalance(100000, transactions, 'hesap-1')).toBe(100000);
  });

  it('işlem yoksa açılış bakiyesini döndürür', () => {
    expect(computeBalance(125075, [], 'hesap-1')).toBe(125075);
  });

  it('float tutarları ve bilinmeyen işlem türlerini reddeder', () => {
    expect(() => computeBalance(100.5, [], 'hesap-1')).toThrow(/tamsayı/);
    expect(() =>
      computeBalance(0, [{ type: 'income', amountMinor: 10.5, accountId: 'hesap-1' }], 'hesap-1'),
    ).toThrow(/tamsayı/);
    expect(() =>
      computeBalance(0, [{ type: 'bogus', amountMinor: 10, accountId: 'hesap-1' } as never], 'hesap-1'),
    ).toThrow(/işlem türü/);
  });

  it('güvenli olmayan toplamı reddeder', () => {
    expect(() =>
      computeBalance(Number.MAX_SAFE_INTEGER, [
        { type: 'income', amountMinor: 10, accountId: 'hesap-1' },
      ], 'hesap-1'),
    ).toThrow(/güvenli/);
  });
});

describe('computeAvailableCredit — plan 6. bölüm senaryosu 7', () => {
  it('kullanılabilir limit = limit − ödenmemiş borç', () => {
    expect(computeAvailableCredit(2000000, 350000)).toBe(1650000);
  });

  it('borç limiti aşarsa negatif döndürür (limit aşımı gizlenmez)', () => {
    expect(computeAvailableCredit(100000, 125000)).toBe(-25000);
  });

  it('float girdileri reddeder', () => {
    expect(() => computeAvailableCredit(100.5, 10)).toThrow(/tamsayı/);
    expect(() => computeAvailableCredit(100, 10.5)).toThrow(/tamsayı/);
  });
});
