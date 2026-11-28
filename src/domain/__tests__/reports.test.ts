import {
  categoryBreakdown,
  lastMonthsTotals,
  monthlyTotals,
  type SplitEntry,
} from '../reports';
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

type ReportEntry = LedgerEntry & { id?: string | null; categoryId?: string | null };

const reportEntry = (
  partial: Partial<ReportEntry> & Pick<ReportEntry, 'type' | 'amountMinor'>,
): ReportEntry => ({
  accountId: 'hesap-1',
  date: '2026-11-15',
  ...partial,
});

const splitEntry = (
  partial: Partial<SplitEntry> & Pick<SplitEntry, 'transactionId' | 'amountMinor'>,
): SplitEntry => ({ categoryId: null, ...partial });

describe('categoryBreakdown', () => {
  it('bölünmüş işlemde alt kalemleri, bölünmemiş işlemde ana kategoriyi sayar', () => {
    const transactions: ReportEntry[] = [
      reportEntry({
        id: 't1',
        type: 'expense',
        amountMinor: 100000,
        categoryId: 'ana-kategori',
        date: '2026-11-10',
      }),
      reportEntry({ id: 't2', type: 'expense', amountMinor: 50000, categoryId: 'market' }),
    ];
    const splits: SplitEntry[] = [
      splitEntry({ transactionId: 't1', categoryId: 'market', amountMinor: 60000 }),
      splitEntry({ transactionId: 't1', categoryId: 'ulastirma', amountMinor: 40000 }),
    ];

    expect(categoryBreakdown(transactions, splits, '2026-11')).toEqual([
      { categoryId: 'market', amountMinor: 110000, percentage: 73.33 },
      { categoryId: 'ulastirma', amountMinor: 40000, percentage: 26.67 },
    ]);
  });

  it('null ve boş kategoriyi Kategorisiz (null id) grubunda toplar', () => {
    const transactions: ReportEntry[] = [
      reportEntry({ id: 't1', type: 'expense', amountMinor: 30000, categoryId: 'market' }),
      reportEntry({ id: 't2', type: 'expense', amountMinor: 20000, categoryId: '' }),
      reportEntry({ id: 't3', type: 'expense', amountMinor: 10000, categoryId: null }),
    ];
    const splits: SplitEntry[] = [
      splitEntry({ transactionId: 't1', categoryId: null, amountMinor: 10000 }),
      splitEntry({ transactionId: 't1', categoryId: '', amountMinor: 5000 }),
      splitEntry({ transactionId: 't1', categoryId: 'market', amountMinor: 15000 }),
    ];

    expect(categoryBreakdown(transactions, splits, '2026-11')).toEqual([
      { categoryId: null, amountMinor: 45000, percentage: 75 },
      { categoryId: 'market', amountMinor: 15000, percentage: 25 },
    ]);
  });

  it('transferleri, silinmiş işlem ve splitları ile diğer ayları hariç tutar', () => {
    const deletedAt = '2026-11-20T00:00:00.000Z';
    const transactions: ReportEntry[] = [
      reportEntry({
        id: 't1',
        type: 'expense',
        amountMinor: 20000,
        categoryId: 'market',
        date: '2026-11-05',
      }),
      reportEntry({
        id: 't2',
        type: 'expense',
        amountMinor: 10000,
        categoryId: 'market',
        date: '2026-11-06',
      }),
      reportEntry({ id: 't3', type: 'transfer', amountMinor: 99000, categoryId: 'market' }),
      reportEntry({ id: 't4', type: 'expense', amountMinor: 88000, categoryId: 'market', deletedAt }),
      reportEntry({
        id: 't5',
        type: 'expense',
        amountMinor: 77000,
        categoryId: 'market',
        date: '2026-10-31',
      }),
      reportEntry({
        id: 't6',
        type: 'expense',
        amountMinor: 66000,
        categoryId: 'market',
        date: '2026-12-01',
      }),
      reportEntry({ id: 't7', type: 'income', amountMinor: 55000, categoryId: 'gelir' }),
    ];
    const splits: SplitEntry[] = [
      splitEntry({ transactionId: 't1', categoryId: 'market', amountMinor: 12000 }),
      splitEntry({
        transactionId: 't1',
        categoryId: 'ulastirma',
        amountMinor: 8000,
        deletedAt,
      }),
      splitEntry({ transactionId: 't2', categoryId: 'market', amountMinor: 9000, deletedAt }),
      splitEntry({ transactionId: 't4', categoryId: 'market', amountMinor: 88000 }),
    ];

    expect(categoryBreakdown(transactions, splits, '2026-11')).toEqual([
      { categoryId: 'market', amountMinor: 22000, percentage: 100 },
    ]);
  });

  it('gelir olmadığında boş dizi döndürür ve geçersiz girdiyi reddeder', () => {
    expect(categoryBreakdown([], [], '2026-11')).toEqual([]);
    expect(() => categoryBreakdown([], [], '2026-13')).toThrow(/YYYY-MM/);
    expect(() =>
      categoryBreakdown(
        [reportEntry({ type: 'expense', amountMinor: 1000, date: 'gecersiz' })],
        [],
        '2026-11',
      ),
    ).toThrow(/tarih/);
  });
});

describe('lastMonthsTotals', () => {
  it('bitiş ayı dahil geriye doğru count ayı eskiden yeniye döndürür', () => {
    const transactions: ReportEntry[] = [
      reportEntry({ type: 'income', amountMinor: 500000, date: '2026-09-01' }),
      reportEntry({ type: 'expense', amountMinor: 120000, date: '2026-09-14' }),
      reportEntry({ type: 'expense', amountMinor: 30000, date: '2026-10-02' }),
      reportEntry({ type: 'income', amountMinor: 20000, date: '2026-11-28' }),
      reportEntry({ type: 'expense', amountMinor: 99000, date: '2026-08-31' }),
      reportEntry({ type: 'income', amountMinor: 88000, date: '2026-12-01' }),
      reportEntry({ type: 'transfer', amountMinor: 77000, date: '2026-10-10' }),
      reportEntry({ type: 'income', amountMinor: 66000, date: '2026-10-11', deletedAt: '2026-11-01' }),
    ];

    expect(lastMonthsTotals(transactions, '2026-11', 3)).toEqual([
      { month: '2026-09', incomeMinor: 500000, expenseMinor: 120000 },
      { month: '2026-10', incomeMinor: 0, expenseMinor: 30000 },
      { month: '2026-11', incomeMinor: 20000, expenseMinor: 0 },
    ]);
  });

  it('yıl sınırını geçer ve boş ayları sıfır tutarla döndürür', () => {
    const transactions: ReportEntry[] = [
      reportEntry({ type: 'expense', amountMinor: 10000, date: new Date(2026, 10, 3) }),
      reportEntry({ type: 'income', amountMinor: 7000, date: '2027-01-02T00:00:00.000Z' }),
    ];

    expect(lastMonthsTotals(transactions, '2027-01', 3)).toEqual([
      { month: '2026-11', incomeMinor: 0, expenseMinor: 10000 },
      { month: '2026-12', incomeMinor: 0, expenseMinor: 0 },
      { month: '2027-01', incomeMinor: 7000, expenseMinor: 0 },
    ]);
    expect(lastMonthsTotals([], '2026-11', 1)).toEqual([
      { month: '2026-11', incomeMinor: 0, expenseMinor: 0 },
    ]);
  });

  it('geçersiz ay anahtarını ve count değerini reddeder', () => {
    expect(() => lastMonthsTotals([], 'Kasım 2026', 3)).toThrow(/YYYY-MM/);
    for (const count of [0, -1, 1.5, Number.NaN, '3' as unknown as number]) {
      expect(() => lastMonthsTotals([], '2026-11', count)).toThrow(/tamsayı/);
    }
  });
});
