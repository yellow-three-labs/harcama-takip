import { format, parseISO } from 'date-fns';

import {
  buildInstallmentSchedule,
  cancelInstallmentPlan,
  installmentDisplay,
  paidInstallmentCount,
  statementDateFor,
  type InstallmentInput,
} from '../installments';

const base: InstallmentInput = {
  totalMinor: 600000,
  count: 6,
  purchaseDate: new Date(2026, 0, 10),
  statementDay: 15,
};

function dates(input: InstallmentInput) {
  return buildInstallmentSchedule(input).map((item) => format(item.statementDate, 'yyyy-MM-dd'));
}

describe('buildInstallmentSchedule — plan 6. bölüm senaryoları', () => {
  it('1) Kesim gününden önceki alışveriş ilk taksiti bu ayın kesimine düşürür', () => {
    const schedule = buildInstallmentSchedule(base);
    expect(schedule).toHaveLength(6);
    expect(dates(base)).toEqual([
      '2026-01-15',
      '2026-02-15',
      '2026-03-15',
      '2026-04-15',
      '2026-05-15',
      '2026-06-15',
    ]);
    expect(schedule.every((item) => item.amountMinor === 100000)).toBe(true);
    expect(schedule.map((item) => item.seq)).toEqual([1, 2, 3, 4, 5, 6]);
  });

  it('2) Kesim gününden sonraki alışveriş ilk taksiti gelecek ayın kesimine düşürür', () => {
    const input = { ...base, purchaseDate: new Date(2026, 0, 16) };
    expect(dates(input)).toEqual([
      '2026-02-15',
      '2026-03-15',
      '2026-04-15',
      '2026-05-15',
      '2026-06-15',
      '2026-07-15',
    ]);
  });

  it('Kesim gününde alışveriş bu ayın kesimine düşer', () => {
    const input = { ...base, purchaseDate: new Date(2026, 0, 15) };
    expect(dates(input)[0]).toBe('2026-01-15');
  });

  it('3) 1.000,00 TL / 3 taksit → 333,34 + 333,33 + 333,33', () => {
    const schedule = buildInstallmentSchedule({
      ...base,
      totalMinor: 100000,
      count: 3,
    });
    expect(schedule.map((item) => item.amountMinor)).toEqual([33334, 33333, 33333]);
    expect(schedule.reduce((sum, item) => sum + item.amountMinor, 0)).toBe(100000);
  });

  it('4) Kesim günü 31 ise şubatta ayın son günü kullanılır', () => {
    const input = { ...base, statementDay: 31, purchaseDate: new Date(2026, 0, 30), count: 3 };
    expect(dates(input)).toEqual(['2026-01-31', '2026-02-28', '2026-03-31']);
  });

  it('4a) Artık yılda şubat 29 olur', () => {
    const input = { ...base, statementDay: 31, purchaseDate: new Date(2028, 0, 30), count: 2 };
    expect(dates(input)).toEqual(['2028-01-31', '2028-02-29']);
  });

  it('5) Vade farkı ana tutardan ayrı alan olarak aynı kurala dağıtılır', () => {
    const schedule = buildInstallmentSchedule({
      ...base,
      totalMinor: 100000,
      count: 3,
      interestMinor: 12000,
    });
    expect(schedule.map((item) => item.amountMinor)).toEqual([33334, 33333, 33333]);
    expect(schedule.map((item) => item.interestMinor)).toEqual([4000, 4000, 4000]);
    expect(schedule.reduce((sum, item) => sum + item.interestMinor, 0)).toBe(12000);
  });

  it('5a) Vade farkı bölünmezse kuruş artığı yalnız ilk taksite eklenir', () => {
    const schedule = buildInstallmentSchedule({
      ...base,
      totalMinor: 100000,
      count: 3,
      interestMinor: 100,
    });
    expect(schedule.map((item) => item.interestMinor)).toEqual([34, 33, 33]);
  });

  it('Ek senaryo: 7 taksitte kuruş artığının tamamı ilk taksite eklenir ve toplam korunur', () => {
    const schedule = buildInstallmentSchedule({
      ...base,
      totalMinor: 100000,
      count: 7,
    });
    expect(schedule.map((item) => item.amountMinor)).toEqual([
      14290, 14285, 14285, 14285, 14285, 14285, 14285,
    ]);
    expect(schedule.reduce((sum, item) => sum + item.amountMinor, 0)).toBe(100000);
  });

  it('5b) 1.000 kuruş vade farkı 7 taksite 148 + 6 × 142 olarak dağılır', () => {
    const schedule = buildInstallmentSchedule({
      ...base,
      totalMinor: 100000,
      count: 7,
      interestMinor: 1000,
    });
    expect(schedule.map((item) => item.interestMinor)).toEqual([148, 142, 142, 142, 142, 142, 142]);
    expect(schedule.reduce((sum, item) => sum + item.interestMinor, 0)).toBe(1000);
  });

  it('ISO tarih girdisini de kabul eder', () => {
    expect(dates({ ...base, purchaseDate: parseISO('2026-01-16') })[0]).toBe('2026-02-15');
  });

  it.each([
    [{ ...base, count: 0 }, 'taksit sayısı'],
    [{ ...base, count: 2.5 }, 'taksit sayısı'],
    [{ ...base, totalMinor: 1000.5 }, 'tutar'],
    [{ ...base, statementDay: 0 }, 'kesim günü'],
    [{ ...base, statementDay: 32 }, 'kesim günü'],
    [{ ...base, interestMinor: -1 }, 'vade farkı'],
  ])('geçersiz girdiyi reddeder: %o', (input) => {
    expect(() => buildInstallmentSchedule(input as InstallmentInput)).toThrow();
  });

  it('sıfır tutarı ve geçersiz tarihi reddeder', () => {
    expect(() => buildInstallmentSchedule({ ...base, totalMinor: 0 })).toThrow(/pozitif/);
    expect(() => buildInstallmentSchedule({ ...base, purchaseDate: 'gecersiz' })).toThrow(/tarih/);
  });
});

describe('statementDateFor — ortak kesim tarihi kuralı', () => {
  it('kesim günü veya öncesindeki tarih o ayın kesimini döndürür', () => {
    expect(format(statementDateFor('2026-01-14', 15), 'yyyy-MM-dd')).toBe('2026-01-15');
    expect(format(statementDateFor('2026-01-15', 15), 'yyyy-MM-dd')).toBe('2026-01-15');
  });

  it('kesim günü geçtiyse sonraki ayın kesimini döndürür', () => {
    expect(format(statementDateFor('2026-01-16', 15), 'yyyy-MM-dd')).toBe('2026-02-15');
    expect(format(statementDateFor('2026-12-20', 15), 'yyyy-MM-dd')).toBe('2027-01-15');
  });

  it('ayda olmayan kesim gününü ayın son gününe çeker', () => {
    expect(format(statementDateFor('2026-02-10', 31), 'yyyy-MM-dd')).toBe('2026-02-28');
    expect(format(statementDateFor('2028-02-10', 31), 'yyyy-MM-dd')).toBe('2028-02-29');
  });

  it('geçersiz kesim gününü ve geçersiz tarihi reddeder', () => {
    expect(() => statementDateFor('2026-01-10', 0)).toThrow(/kesim günü/i);
    expect(() => statementDateFor('2026-01-10', 32)).toThrow(/kesim günü/i);
    expect(() => statementDateFor('gecersiz', 15)).toThrow(/tarih/i);
  });
});

describe('cancelInstallmentPlan', () => {
  const schedule = buildInstallmentSchedule({
    ...base,
    totalMinor: 100000,
    count: 3,
    interestMinor: 12000,
  });

  it('6) 3. taksitten sonra iade kalan taksitleri ters kayıtla kapatır', () => {
    const reversals = cancelInstallmentPlan(schedule, 1);
    expect(reversals).toHaveLength(2);
    expect(reversals.map((item) => item.seq)).toEqual([2, 3]);
    expect(reversals.map((item) => item.amountMinor)).toEqual([-33333, -33333]);
    expect(reversals.map((item) => item.interestMinor)).toEqual([-4000, -4000]);
    expect(reversals[0].statementDate).toEqual(schedule[1].statementDate);
    expect(schedule[0].amountMinor).toBe(33334);
  });

  it('tüm taksitler öndeyse ters kayıt üretmez', () => {
    expect(cancelInstallmentPlan(schedule, 3)).toEqual([]);
    expect(cancelInstallmentPlan(schedule, 5)).toEqual([]);
  });

  it('ödenmemiş taksit sayısı geçersizse hata fırlatır', () => {
    expect(() => cancelInstallmentPlan(schedule, -1)).toThrow();
    expect(() => cancelInstallmentPlan(schedule, 1.5)).toThrow();
  });
});

describe('paidInstallmentCount', () => {
  const schedule = buildInstallmentSchedule({ ...base, purchaseDate: new Date(2026, 8, 10) });

  it('kesim tarihi bugüne (dahil) gelmiş taksitleri sayar', () => {
    expect(paidInstallmentCount(schedule, new Date(2026, 9, 20))).toBe(2);
    expect(paidInstallmentCount(schedule, new Date(2026, 8, 15))).toBe(1);
    expect(paidInstallmentCount(schedule, new Date(2026, 8, 14))).toBe(0);
  });

  it('ters kayıtları (negatif tutarları) saymaz', () => {
    const items = [...schedule.slice(0, 2), ...cancelInstallmentPlan(schedule, 2)];
    expect(paidInstallmentCount(items, new Date(2027, 5, 1))).toBe(2);
  });

  it('geçersiz tarihi reddeder', () => {
    expect(() => paidInstallmentCount(schedule, 'gecersiz')).toThrow(/tarih/);
  });
});

describe('installmentDisplay — liste satırındaki taksit özeti', () => {
  const itemsOf = (input: InstallmentInput, cancelAfter?: number) => {
    const schedule = buildInstallmentSchedule(input);
    return [...schedule, ...(cancelAfter == null ? [] : cancelInstallmentPlan(schedule, cancelAfter))];
  };

  it('eşit taksitlerde tutarı ve taksit sayısını verir', () => {
    expect(
      installmentDisplay(itemsOf({ ...base, purchaseDate: '2026-11-10' }), { count: 6 }),
    ).toEqual({ amountMinor: 100000, count: 6, hasInterest: false });
  });

  it('kuruş artığı varsa ilk taksiti değil çoğunluk tutarını gösterir', () => {
    expect(
      installmentDisplay(itemsOf({ ...base, totalMinor: 600000, count: 7 }), { count: 7 }),
    ).toEqual({ amountMinor: 85714, count: 7, hasInterest: false });
  });

  it('vade farkı varsa işaretler', () => {
    expect(
      installmentDisplay(
        itemsOf({ ...base, totalMinor: 300000, count: 3, interestMinor: 12000 }),
        { count: 3, interestMinor: 12000 },
      ),
    ).toEqual({ amountMinor: 100000, count: 3, hasInterest: true });
  });

  it('iptal ters kayıtları çoğunluk tutarını ve taksit sayısını bozmaz', () => {
    expect(
      installmentDisplay(itemsOf({ ...base, purchaseDate: '2026-11-10' }, 3), { count: 6 }),
    ).toEqual({ amountMinor: 100000, count: 6, hasInterest: false });
  });

  it('kalem yoksa özet döndürmez', () => {
    expect(installmentDisplay([], { count: 6 })).toBeNull();
  });
});
