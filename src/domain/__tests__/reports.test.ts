import { monthlyTotals } from '../reports';
import type { LedgerEntry } from '../types';

const november = (partial: Partial<LedgerEntry> & Pick<LedgerEntry, 'type' | 'amountMinor'>): LedgerEntry => ({
  accountId: 'hesap-1',
  date: '2026-11-15',
  ...partial,
});

describe('monthlyTotals', () => {
  it('gelir ve gideri toplar, transferleri hariç tutar', () => {
    const transactions: LedgerEntry[] = [
      november({ type: 'income', amountMinor: 5000000 }),
      november({ type: 'income', amountMinor: 250000, date: '2026-11-28' }),
      november({ type: 'expense', amountMinor: 150000 }),
      november({ type: 'expense', amountMinor: 999999, date: new Date(2026, 10, 20) }),
      november({ type: 'transfer', amountMinor: 700000 }),
    ];
    expect(monthlyTotals(transactions, '2026-11')).toEqual({
      incomeMinor: 5250000,
      expenseMinor: 1149999,
    });
  });

  it('diğer ayları ve silinmiş işlemleri yok sayar', () => {
    const transactions: LedgerEntry[] = [
      november({ type: 'expense', amountMinor: 10000, date: '2026-10-31' }),
      november({ type: 'expense', amountMinor: 20000, date: '2026-12-01' }),
      november({ type: 'income', amountMinor: 30000, deletedAt: '2026-11-20T00:00:00.000Z' }),
    ];
    expect(monthlyTotals(transactions, '2026-11')).toEqual({ incomeMinor: 0, expenseMinor: 0 });
  });

  it('işlem yoksa sıfır döndürür', () => {
    expect(monthlyTotals([], '2026-11')).toEqual({ incomeMinor: 0, expenseMinor: 0 });
  });

  it('geçersiz ay anahtarını veya tarihi reddeder', () => {
    expect(() => monthlyTotals([], ' Kasım 2026')).toThrow(/YYYY-MM/);
    expect(() =>
      monthlyTotals([november({ type: 'income', amountMinor: 1000, date: 'gecersiz' })], '2026-11'),
    ).toThrow(/tarih/);
  });
});
