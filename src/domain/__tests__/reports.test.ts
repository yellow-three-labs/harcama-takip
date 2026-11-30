import { buildInstallmentSchedule, cancelInstallmentPlan } from '../installments';
import {
  categoryBreakdown,
  expandInstallments,
  lastMonthsTotals,
  monthlyTotals,
  periodTotals,
  type InstallmentReportItem,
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

type ReportEntry = LedgerEntry & {
  id?: string | null;
  categoryId?: string | null;
  installmentPlanId?: string | null;
};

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

function planItems(
  planId: string,
  schedule: readonly {
    amountMinor: number;
    interestMinor: number;
    statementDate: Date;
  }[],
): InstallmentReportItem[] {
  return schedule.map((item) => ({
    planId,
    amountMinor: item.amountMinor,
    interestMinor: item.interestMinor,
    statementDate: item.statementDate,
    deletedAt: null,
  }));
}

const scheduleFor = (
  purchaseDate: string,
  count: number,
  interestMinor = 0,
  totalMinor = 600000,
) =>
  buildInstallmentSchedule({
    totalMinor,
    count,
    interestMinor,
    purchaseDate,
    statementDay: 15,
  });

const installmentPurchase = (date: string, planId = 'plan-1'): ReportEntry =>
  reportEntry({
    id: `islem-${planId}`,
    type: 'expense',
    amountMinor: 600000,
    categoryId: 'alisveris',
    date,
    installmentPlanId: planId,
  });

describe('expandInstallments', () => {
  it('taksitli işlemi kesim tarihli kalemlere böler, diğer işlemleri korur', () => {
    const schedule = scheduleFor('2026-11-10', 2);
    const plain = reportEntry({ id: 't2', type: 'expense', amountMinor: 25000, date: '2026-11-11' });
    const rows = expandInstallments(
      [installmentPurchase('2026-11-10'), plain],
      planItems('plan-1', schedule),
    );

    expect(rows).toHaveLength(3);
    expect(rows.filter((row) => row.fromInstallment).map((row) => row.date)).toEqual([
      new Date(2026, 10, 15),
      new Date(2026, 11, 15),
    ]);
    expect(rows.filter((row) => row.fromInstallment).map((row) => row.amountMinor)).toEqual([
      300000, 300000,
    ]);
    expect(rows.find((row) => !row.fromInstallment)?.categoryId).toBeNull();
  });

  it('silinmiş işlemin ve silinmiş kalemin kalemlerini dışarıda bırakır', () => {
    const schedule = scheduleFor('2026-11-10', 2);
    const items = planItems('plan-1', schedule);
    items[1].deletedAt = '2026-11-30';

    expect(
      expandInstallments(
        [reportEntry({ ...installmentPurchase('2026-11-10'), deletedAt: '2026-12-01' })],
        items,
      ),
    ).toEqual([]);
    expect(expandInstallments([installmentPurchase('2026-11-10')], items)).toHaveLength(1);
  });

  it('geçersiz kesim tarihini reddeder', () => {
    expect(() =>
      expandInstallments([installmentPurchase('2026-11-10')], [
        {
          planId: 'plan-1',
          amountMinor: 100000,
          interestMinor: 0,
          statementDate: 'gecersiz',
        },
      ]),
    ).toThrow(/tarih/);
  });
});

describe('taksitli gider raporları', () => {
  it('6.000 TL / 6 taksit: Kasım dahil altı aya 1.000 TL yazılır, ana tarihe yazılmaz', () => {
    const transactions = [installmentPurchase('2026-11-10')];
    const items = planItems('plan-1', scheduleFor('2026-11-10', 6));

    expect(monthlyTotals(transactions, '2026-11', items)).toEqual({
      incomeMinor: 0,
      expenseMinor: 100000,
    });
    expect(lastMonthsTotals(transactions, '2027-04', 6, items)).toEqual([
      { month: '2026-11', incomeMinor: 0, expenseMinor: 100000 },
      { month: '2026-12', incomeMinor: 0, expenseMinor: 100000 },
      { month: '2027-01', incomeMinor: 0, expenseMinor: 100000 },
      { month: '2027-02', incomeMinor: 0, expenseMinor: 100000 },
      { month: '2027-03', incomeMinor: 0, expenseMinor: 100000 },
      { month: '2027-04', incomeMinor: 0, expenseMinor: 100000 },
    ]);
  });

  it('kesim gününden sonraki alışverişte ilk taksit gelecek aya düşer', () => {
    const transactions = [installmentPurchase('2026-11-20')];
    const items = planItems('plan-1', scheduleFor('2026-11-20', 6));

    expect(monthlyTotals(transactions, '2026-11', items)).toEqual({
      incomeMinor: 0,
      expenseMinor: 0,
    });
    expect(monthlyTotals(transactions, '2026-12', items)).toEqual({
      incomeMinor: 0,
      expenseMinor: 100000,
    });
  });

  it('vade farkı her ayın taksitine eklenir', () => {
    const transactions = [installmentPurchase('2026-11-10')];
    const items = planItems('plan-1', scheduleFor('2026-11-10', 3, 12000, 300000));

    expect(lastMonthsTotals(transactions, '2027-01', 3, items).map((item) => item.expenseMinor)).toEqual(
      [104000, 104000, 104000],
    );
  });

  it('iptal ters kayıtları kalan ayları aynı ayda sıfırlar', () => {
    const schedule = scheduleFor('2026-11-10', 6);
    const transactions = [installmentPurchase('2026-11-10')];
    const items = planItems('plan-1', [...schedule, ...cancelInstallmentPlan(schedule, 3)]);

    expect(lastMonthsTotals(transactions, '2027-04', 6, items).map((item) => item.expenseMinor)).toEqual(
      [100000, 100000, 100000, 0, 0, 0],
    );
    expect(categoryBreakdown(transactions, [], '2027-02', items)).toEqual([]);
  });

  it('silinmiş işlemin kalemleri sayılmaz, taksitsiz işlemler eskisi gibi sayılır', () => {
    const items = planItems('plan-1', scheduleFor('2026-11-10', 6));
    const deleted = reportEntry({
      ...installmentPurchase('2026-11-10'),
      deletedAt: '2026-11-30',
    });
    const plain = reportEntry({ id: 't2', type: 'expense', amountMinor: 25000, date: '2026-11-11' });

    expect(monthlyTotals([deleted], '2026-11', items)).toEqual({ incomeMinor: 0, expenseMinor: 0 });
    expect(monthlyTotals([deleted, plain], '2026-11', items)).toEqual({
      incomeMinor: 0,
      expenseMinor: 25000,
    });
    expect(categoryBreakdown([deleted], [], '2026-11', items)).toEqual([]);
  });

  it('gün ve hafta dönemlerinde taksit kalemi kesim tarihine düşer', () => {
    const transactions = [installmentPurchase('2026-11-10')];
    const items = planItems('plan-1', scheduleFor('2026-11-10', 2));

    const daily = periodTotals(transactions, 'day', new Date(2026, 10, 15, 12), 1, items);
    expect(daily).toHaveLength(1);
    expect(daily[0]).toMatchObject({
      key: '2026-11-15',
      incomeMinor: 0,
      expenseMinor: 300000,
    });

    // 15 Kasım 2026 Pazar; Pazartesi başlangıçlı hafta 9 Kasım'da başlar.
    const weekly = periodTotals(transactions, 'week', new Date(2026, 10, 15, 12), 1, items);
    expect(weekly[0].start).toEqual(new Date(2026, 10, 9));
    expect(weekly[0].expenseMinor).toBe(300000);

    // 16 Kasım'da başlayan haftada ilk taksit yoktur, ikinci taksit Aralık'tadır.
    const nextWeek = periodTotals(transactions, 'week', new Date(2026, 10, 16, 12), 1, items);
    expect(nextWeek[0].expenseMinor).toBe(0);
  });

  it('kategori dağılımında yalnız o ayın taksit kalemi ve ana işlemin kategorisi sayılır', () => {
    const transactions = [
      installmentPurchase('2026-11-10'),
      reportEntry({ id: 't2', type: 'expense', amountMinor: 50000, categoryId: 'market' }),
    ];
    // Bölünmüş olsa bile taksit kalemi ana işlemin kategorisini kullanır.
    const splits = [splitEntry({ transactionId: 'islem-plan-1', categoryId: 'baska', amountMinor: 600000 })];
    const items = planItems('plan-1', scheduleFor('2026-11-10', 6));

    expect(categoryBreakdown(transactions, splits, '2026-11', items)).toEqual([
      { categoryId: 'alisveris', amountMinor: 100000, percentage: 66.67 },
      { categoryId: 'market', amountMinor: 50000, percentage: 33.33 },
    ]);
    expect(categoryBreakdown(transactions, splits, '2026-12', items)).toEqual([
      { categoryId: 'alisveris', amountMinor: 100000, percentage: 100 },
    ]);
  });
});

describe('periodTotals', () => {
  it('gün sınırında 23:59 ile 00:00 ayrı günlere düşer', () => {
    const transactions: ReportEntry[] = [
      reportEntry({ type: 'expense', amountMinor: 1000, date: new Date(2026, 10, 29, 23, 59) }),
      reportEntry({ type: 'income', amountMinor: 2000, date: new Date(2026, 10, 30, 0, 0) }),
    ];

    const result = periodTotals(transactions, 'day', new Date(2026, 10, 30, 12), 2);

    expect(result.map((item) => item.key)).toEqual(['2026-11-29', '2026-11-30']);
    expect(result[0]).toMatchObject({ incomeMinor: 0, expenseMinor: 1000 });
    expect(result[1]).toMatchObject({ incomeMinor: 2000, expenseMinor: 0 });
    expect(result[1].start).toEqual(new Date(2026, 10, 30));
  });

  it('Pazar gecesi ile Pazartesi sabahı ayrı haftalara düşer', () => {
    const transactions: ReportEntry[] = [
      reportEntry({ type: 'expense', amountMinor: 1000, date: new Date(2026, 10, 29, 23, 59) }),
      reportEntry({ type: 'income', amountMinor: 2000, date: new Date(2026, 10, 30, 0, 0) }),
    ];

    const result = periodTotals(transactions, 'week', new Date(2026, 11, 2, 12), 2);

    expect(result.map((item) => item.key)).toEqual(['2026-11-23', '2026-11-30']);
    expect(result[0]).toMatchObject({ incomeMinor: 0, expenseMinor: 1000 });
    expect(result[1]).toMatchObject({ incomeMinor: 2000, expenseMinor: 0 });
    expect(result[0].start).toEqual(new Date(2026, 10, 23));
    expect(result[1].start).toEqual(new Date(2026, 10, 30));
  });

  it('ay sınırında ayın son günü ile ilk günü ayırır', () => {
    const transactions: ReportEntry[] = [
      reportEntry({ type: 'expense', amountMinor: 1000, date: new Date(2026, 9, 31, 23, 59) }),
      reportEntry({ type: 'income', amountMinor: 2000, date: new Date(2026, 10, 1, 0, 0) }),
    ];

    const result = periodTotals(transactions, 'month', new Date(2026, 10, 20), 3);

    expect(result.map((item) => item.key)).toEqual(['2026-09', '2026-10', '2026-11']);
    expect(result[1]).toMatchObject({ incomeMinor: 0, expenseMinor: 1000 });
    expect(result[2]).toMatchObject({ incomeMinor: 2000, expenseMinor: 0 });
  });

  it('ay dönemi lastMonthsTotals ile aynı sonucu verir', () => {
    const transactions: ReportEntry[] = [
      reportEntry({ type: 'income', amountMinor: 500000, date: '2026-09-01' }),
      reportEntry({ type: 'expense', amountMinor: 120000, date: '2026-09-14' }),
      reportEntry({ type: 'expense', amountMinor: 30000, date: '2026-10-02' }),
      reportEntry({ type: 'income', amountMinor: 20000, date: '2026-11-28' }),
      reportEntry({ type: 'transfer', amountMinor: 77000, date: '2026-10-10' }),
    ];

    const periods = periodTotals(transactions, 'month', new Date(2026, 10, 1), 3).map(
      ({ key, incomeMinor, expenseMinor }) => ({ month: key, incomeMinor, expenseMinor }),
    );

    expect(periods).toEqual(lastMonthsTotals(transactions, '2026-11', 3));
  });

  it('transferleri saymaz, boş dönemleri sıfırla listeye koyar', () => {
    const transactions: ReportEntry[] = [
      reportEntry({ type: 'transfer', amountMinor: 90000, date: new Date(2026, 10, 29, 12) }),
      reportEntry({ type: 'expense', amountMinor: 1000, date: new Date(2026, 10, 30, 12) }),
    ];

    const result = periodTotals(transactions, 'day', new Date(2026, 10, 30, 12), 3);

    expect(result.map((item) => item.key)).toEqual(['2026-11-28', '2026-11-29', '2026-11-30']);
    expect(result.map((item) => item.expenseMinor)).toEqual([0, 0, 1000]);
    expect(result.map((item) => item.incomeMinor)).toEqual([0, 0, 0]);
  });

  it('geçersiz bitiş tarihini ve dönem sayısını reddeder', () => {
    expect(() => periodTotals([], 'day', new Date(Number.NaN), 1)).toThrow(/tarih/);
    for (const count of [0, -1, 1.5, Number.NaN, '3' as unknown as number]) {
      expect(() => periodTotals([], 'week', new Date(2026, 10, 30), count)).toThrow(/tamsayı/);
    }
  });
});
