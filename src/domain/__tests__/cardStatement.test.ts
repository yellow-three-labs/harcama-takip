import { format } from 'date-fns';

import {
  cardStatementSummary,
  type CardPayment,
  type CardStatementExpense,
  type CardStatementInput,
  type InstallmentCharge,
} from '../cardStatement';
import { buildInstallmentSchedule } from '../installments';

function expense(
  partial: Partial<CardStatementExpense> & Pick<CardStatementExpense, 'amountMinor'>,
): CardStatementExpense {
  return {
    id: 'gider-1',
    accountId: 'kart-1',
    type: 'expense',
    date: '2026-01-10',
    ...partial,
  };
}

function installment(
  partial: Partial<InstallmentCharge> & Pick<InstallmentCharge, 'amountMinor'>,
): InstallmentCharge {
  return {
    seq: 1,
    statementDate: '2026-01-15',
    interestMinor: 0,
    ...partial,
  };
}

function payment(amountMinor: number, date = '2026-01-10'): CardPayment {
  return { date, amountMinor };
}

function summary(overrides: Partial<CardStatementInput> = {}) {
  const input: CardStatementInput = {
    statementDay: 15,
    limitMinor: 500000,
    today: '2026-01-10',
    expenses: [],
    installmentItems: [],
    payments: [],
    ...overrides,
  };
  return cardStatementSummary(input);
}

function day(date: Date): string {
  return format(date, 'yyyy-MM-dd');
}

describe('cardStatementSummary — taksitsiz giderlerin kesim tarihine göre dağılımı', () => {
  it('kesim günü ve öncesi aktif kesime, sonrası bir sonraki kesime düşer', () => {
    const result = summary({
      expenses: [
        expense({ id: 'a', date: '2026-01-09', amountMinor: 10000 }),
        expense({ id: 'b', date: '2026-01-15', amountMinor: 20000 }),
        expense({ id: 'c', date: '2026-01-16', amountMinor: 30000 }),
        expense({ id: 'd', date: '2026-02-15', amountMinor: 40000 }),
      ],
    });

    expect(day(result.currentStatementDate)).toBe('2026-01-15');
    expect(result.currentPeriodMinor).toBe(30000);
    expect(result.nextPeriodMinor).toBe(70000);
    expect(result.availableLimitMinor).toBe(500000 - 100000);
  });

  it('kesim günü geçtiyse aktif kesim bir sonraki aya kayar ve tüm girdiler yeniden sınıflandırılır', () => {
    const result = summary({
      today: '2026-01-20',
      expenses: [
        expense({ id: 'a', date: '2026-01-14', amountMinor: 10000 }),
        expense({ id: 'b', date: '2026-02-15', amountMinor: 20000 }),
        expense({ id: 'c', date: '2026-02-16', amountMinor: 30000 }),
      ],
    });

    expect(day(result.currentStatementDate)).toBe('2026-02-15');
    expect(result.currentPeriodMinor).toBe(30000);
    expect(result.nextPeriodMinor).toBe(30000);
    expect(result.availableLimitMinor).toBe(500000 - 60000);
  });

  it('bugün kesim günündeyse kesim henüz kapanmamış sayılır', () => {
    const result = summary({
      today: '2026-01-15',
      expenses: [
        expense({ date: '2026-01-15', amountMinor: 1000 }),
        expense({ date: '2026-01-16', amountMinor: 2000 }),
      ],
    });

    expect(day(result.currentStatementDate)).toBe('2026-01-15');
    expect(result.currentPeriodMinor).toBe(1000);
    expect(result.nextPeriodMinor).toBe(2000);
  });

  it('kesim günündeki işlemler saatten bağımsız olarak aktif kesime girer', () => {
    const result = summary({
      expenses: [expense({ date: '2026-01-15T23:45:00', amountMinor: 5000 })],
      payments: [payment(1000, '2026-01-15T00:30:00')],
    });

    expect(result.currentPeriodMinor).toBe(4000);
    expect(result.nextPeriodMinor).toBe(0);
  });

  it('Date girdisini de kabul eder', () => {
    const result = summary({ today: new Date(2026, 0, 20) });
    expect(day(result.currentStatementDate)).toBe('2026-02-15');
  });

  it('işlem yoksa sıfır borç ve tam limit döndürür', () => {
    expect(summary()).toEqual({
      currentStatementDate: new Date(2026, 0, 15),
      currentPeriodMinor: 0,
      nextPeriodMinor: 0,
      availableLimitMinor: 500000,
    });
  });
});

describe('cardStatementSummary — 31 kesim günü ve ay sonu kuralı', () => {
  it('31 olan kesim günü şubatta ayın son gününe çekilir', () => {
    const result = summary({
      statementDay: 31,
      today: '2026-02-20',
      expenses: [
        expense({ date: '2026-02-28', amountMinor: 5000 }),
        expense({ date: '2026-03-01', amountMinor: 7000 }),
      ],
    });

    expect(day(result.currentStatementDate)).toBe('2026-02-28');
    expect(result.currentPeriodMinor).toBe(5000);
    expect(result.nextPeriodMinor).toBe(7000);
  });

  it('artık yılda şubat 29, 31 kesim günü için kesim tarihidir', () => {
    const result = summary({ statementDay: 31, today: '2028-02-29' });
    expect(day(result.currentStatementDate)).toBe('2028-02-29');
  });

  it('31 tarihi olmayan aylarda kesim ayın son günüdür, sonraki ay yeniden 31\'dir', () => {
    const january = summary({ statementDay: 31, today: '2026-01-30' });
    const march = summary({ statementDay: 31, today: '2026-03-01' });

    expect(day(january.currentStatementDate)).toBe('2026-01-31');
    expect(day(march.currentStatementDate)).toBe('2026-03-31');
  });
});

describe('cardStatementSummary — taksit kalemleri', () => {
  it('taksitleri kendi kesim tarihlerine göre dağıtır ve vade farkını borca ekler', () => {
    const schedule = buildInstallmentSchedule({
      totalMinor: 300000,
      count: 3,
      interestMinor: 9000,
      purchaseDate: '2026-01-10',
      statementDay: 15,
    });

    const result = summary({ today: '2026-01-05', installmentItems: schedule });

    expect(schedule.map((item) => day(item.statementDate))).toEqual([
      '2026-01-15',
      '2026-02-15',
      '2026-03-15',
    ]);
    expect(result.currentPeriodMinor).toBe(103000);
    // Kesim tarihinden sonraki tüm kalemler "sonrası → nextPeriod" kuralına girer.
    expect(result.nextPeriodMinor).toBe(206000);
    // Limit hesabı üç taksitin tamamını (ana tutar + vade farkı) görür.
    expect(result.availableLimitMinor).toBe(500000 - 309000);
  });

  it('taksitli alışverişin tam tutarlı ana kaydı verilse bile çift sayılmaz', () => {
    const schedule = buildInstallmentSchedule({
      totalMinor: 300000,
      count: 3,
      purchaseDate: '2026-01-10',
      statementDay: 15,
    });

    const result = summary({
      expenses: [
        expense({
          id: 'ana-kayit',
          date: '2026-01-10',
          amountMinor: 300000,
          installmentPlanId: 'plan-1',
        }),
        expense({
          id: 'silinmis',
          date: '2026-01-11',
          amountMinor: 99999,
          deletedAt: '2026-01-12T00:00:00.000Z',
        }),
        expense({ id: 'taksitsiz', date: '2026-01-12', amountMinor: 5000 }),
        expense({ id: 'plansiz', date: '2026-01-13', amountMinor: 1500, installmentPlanId: null }),
      ],
      installmentItems: schedule,
    });

    expect(result.currentPeriodMinor).toBe(5000 + 1500 + 100000);
    expect(result.nextPeriodMinor).toBe(200000);
    expect(result.availableLimitMinor).toBe(500000 - (300000 + 5000 + 1500));
  });
});

describe('cardStatementSummary — ödemeler ve limit', () => {
  it('kesim tarihine kadarki ödeme aktif dönemi, sonrasındaki ödeme bir sonraki dönemi düşürür', () => {
    const result = summary({
      expenses: [expense({ date: '2026-01-10', amountMinor: 20000 })],
      payments: [
        payment(5000, '2026-01-12'),
        payment(2000, '2026-01-15'),
        payment(3000, '2026-01-16'),
      ],
    });

    expect(result.currentPeriodMinor).toBe(20000 - 7000);
    expect(result.nextPeriodMinor).toBe(-3000);
    expect(result.availableLimitMinor).toBe(500000 - 20000 + 10000);
  });

  it('ödeme tek başına dönem bakiyesini negatif yapabilir, limit iadesi yine görünür', () => {
    const result = summary({ payments: [payment(10000, '2026-01-20')] });

    expect(result.currentPeriodMinor).toBe(0);
    expect(result.nextPeriodMinor).toBe(-10000);
    expect(result.availableLimitMinor).toBe(510000);
  });

  it('limit aşımında negatif değer döner, sıfıra kırpmaz', () => {
    const result = summary({
      limitMinor: 10000,
      expenses: [expense({ amountMinor: 15000 })],
    });

    expect(result.currentPeriodMinor).toBe(15000);
    expect(result.availableLimitMinor).toBe(-5000);
  });
});

describe('cardStatementSummary — geçersiz girdiler', () => {
  const invalidCases: Array<[string, () => unknown, RegExp]> = [
    ['kesim günü sıfır', () => summary({ statementDay: 0 }), /kesim günü/i],
    ['kesim günü 32', () => summary({ statementDay: 32 }), /kesim günü/i],
    ['kesim günü kesirli', () => summary({ statementDay: 1.5 }), /kesim günü/i],
    ['limit kesirli', () => summary({ limitMinor: 1000.5 }), /kuruş/i],
    ['limit sayı değil', () => summary({ limitMinor: NaN }), /kuruş/i],
    [
      'gider tutarı kesirli',
      () => summary({ expenses: [expense({ amountMinor: 10.5 })] }),
      /kuruş/i,
    ],
    [
      'taksit tutarı kesirli',
      () => summary({ installmentItems: [installment({ amountMinor: 10.5 })] }),
      /kuruş/i,
    ],
    [
      'vade farkı kesirli',
      () => summary({ installmentItems: [installment({ amountMinor: 100, interestMinor: 1.5 })] }),
      /kuruş/i,
    ],
    ['ödeme tutarı kesirli', () => summary({ payments: [payment(10.5)] }), /kuruş/i],
    ['bugün tarihi geçersiz', () => summary({ today: 'gecersiz' }), /tarih/i],
    [
      'gider tarihi geçersiz',
      () => summary({ expenses: [expense({ date: 'gecersiz', amountMinor: 100 })] }),
      /tarih/i,
    ],
    [
      'taksit kesim tarihi geçersiz',
      () =>
        summary({
          installmentItems: [installment({ amountMinor: 100, statementDate: 'gecersiz' })],
        }),
      /tarih/i,
    ],
    ['ödeme tarihi geçersiz', () => summary({ payments: [payment(100, 'gecersiz')] }), /tarih/i],
  ];

  it.each(invalidCases)('%s reddedilir', (_label, run, message) => {
    expect(run).toThrow(message);
  });
});
