import {
  dueOccurrences,
  firstOccurrence,
  nextOccurrence,
  type RecurringRuleLike,
} from '../recurring';

const d = (iso: string) => new Date(`${iso}T00:00:00`);

const monthly: RecurringRuleLike = {
  frequency: 'monthly',
  dayOfMonth: 15,
  weekday: null,
  monthOfYear: null,
  nextDueDate: d('2026-01-15'),
  endDate: null,
  paused: false,
};

describe('nextOccurrence', () => {
  it('aylık: sonraki ayın aynı günü', () => {
    expect(nextOccurrence(monthly, d('2026-01-15'))).toEqual(d('2026-02-15'));
    expect(nextOccurrence(monthly, d('2026-12-15'))).toEqual(d('2027-01-15'));
  });

  it('aylık: ayda gün yoksa ayın son günü (31 → Şubat)', () => {
    const rule = { ...monthly, dayOfMonth: 31 };
    expect(nextOccurrence(rule, d('2026-01-31'))).toEqual(d('2026-02-28'));
  });

  it('aylık: sonraki ayda gün varsa orijinal güne döner (31 → Şubat → Mart)', () => {
    const rule = { ...monthly, dayOfMonth: 31 };
    // Şubat sonrası Mart 31 olmalı (orijinal gün korunur)
    expect(nextOccurrence(rule, d('2026-02-28'))).toEqual(d('2026-03-31'));
  });

  it('aylık: artık yılda 29 Şubat', () => {
    const rule = { ...monthly, dayOfMonth: 29 };
    expect(nextOccurrence(rule, d('2024-01-29'))).toEqual(d('2024-02-29'));
    expect(nextOccurrence(rule, d('2024-02-29'))).toEqual(d('2024-03-29'));
  });

  it('aylık: artık olmayan yılda 29 → 28 Şubat', () => {
    const rule = { ...monthly, dayOfMonth: 29 };
    expect(nextOccurrence(rule, d('2025-01-29'))).toEqual(d('2025-02-28'));
  });

  it('haftalık: 7 gün sonra', () => {
    const rule: RecurringRuleLike = {
      frequency: 'weekly',
      dayOfMonth: null,
      weekday: 1, // Pazartesi
      monthOfYear: null,
      nextDueDate: d('2026-03-02'),
    };
    expect(nextOccurrence(rule, d('2026-03-02'))).toEqual(d('2026-03-09'));
  });

  it('yıllık: sonraki yıl aynı ay/gün', () => {
    const rule: RecurringRuleLike = {
      frequency: 'yearly',
      dayOfMonth: 10,
      weekday: null,
      monthOfYear: 4,
      nextDueDate: d('2026-04-10'),
    };
    expect(nextOccurrence(rule, d('2026-04-10'))).toEqual(d('2027-04-10'));
  });

  it('yıllık: 29 Şubat artık olmayan yılda 28 Şubat olur', () => {
    const rule: RecurringRuleLike = {
      frequency: 'yearly',
      dayOfMonth: 29,
      weekday: null,
      monthOfYear: 2,
      nextDueDate: d('2024-02-29'),
    };
    expect(nextOccurrence(rule, d('2024-02-29'))).toEqual(d('2025-02-28'));
    expect(nextOccurrence(rule, d('2025-02-28'))).toEqual(d('2026-02-28'));
  });

  it('yıl geçişi (aylık Aralık → Ocak)', () => {
    expect(nextOccurrence(monthly, d('2026-12-15'))).toEqual(d('2027-01-15'));
  });
});

describe('firstOccurrence', () => {
  it('start dahil ise start döner', () => {
    expect(firstOccurrence(monthly, d('2026-01-15'))).toEqual(d('2026-01-15'));
  });

  it('start günden önceyse aynı ayın günü', () => {
    expect(firstOccurrence(monthly, d('2026-01-10'))).toEqual(d('2026-01-15'));
  });

  it('start günden sonraysa sonraki ay', () => {
    expect(firstOccurrence(monthly, d('2026-01-20'))).toEqual(d('2026-02-15'));
  });

  it('ayda gün yoksa ayın son günü (start dahil değerlendirmesi)', () => {
    const rule = { ...monthly, dayOfMonth: 31 };
    expect(firstOccurrence(rule, d('2026-02-10'))).toEqual(d('2026-02-28'));
    // start tam sıkıştırılmış gün ise dahil sayılır
    expect(firstOccurrence(rule, d('2026-02-28'))).toEqual(d('2026-02-28'));
  });

  it('haftalık: aynı haftanın günü dahil', () => {
    const rule: RecurringRuleLike = {
      frequency: 'weekly',
      dayOfMonth: null,
      weekday: 3, // Çarşamba
      monthOfYear: null,
      nextDueDate: null,
    };
    // 2026-03-02 Pazartesi, sonraki Çarşamba 2026-03-04
    expect(firstOccurrence(rule, d('2026-03-02'))).toEqual(d('2026-03-04'));
    // Çarşamba günü dahil
    expect(firstOccurrence(rule, d('2026-03-04'))).toEqual(d('2026-03-04'));
  });

  it('yıllık: bu yılın tarihi geçmişse gelecek yıl', () => {
    const rule: RecurringRuleLike = {
      frequency: 'yearly',
      dayOfMonth: 10,
      weekday: null,
      monthOfYear: 4,
      nextDueDate: null,
    };
    expect(firstOccurrence(rule, d('2026-05-01'))).toEqual(d('2027-04-10'));
    expect(firstOccurrence(rule, d('2026-03-01'))).toEqual(d('2026-04-10'));
  });
});

describe('dueOccurrences', () => {
  it('nextDueDate <= today olan tüm dönemleri döndürür (geriye dönük yakalama)', () => {
    const rule = { ...monthly, nextDueDate: d('2026-01-15') };
    expect(dueOccurrences(rule, d('2026-03-20'))).toEqual([
      d('2026-01-15'),
      d('2026-02-15'),
      d('2026-03-15'),
    ]);
  });

  it('bugün tam vade günü ise dahildir', () => {
    const rule = { ...monthly, nextDueDate: d('2026-03-15') };
    expect(dueOccurrences(rule, d('2026-03-15'))).toEqual([d('2026-03-15')]);
  });

  it('gelecek vade boş döner', () => {
    const rule = { ...monthly, nextDueDate: d('2026-04-15') };
    expect(dueOccurrences(rule, d('2026-03-20'))).toEqual([]);
  });

  it('endDate sonrası hariç', () => {
    const rule = { ...monthly, nextDueDate: d('2026-01-15'), endDate: d('2026-02-20') };
    expect(dueOccurrences(rule, d('2026-06-01'))).toEqual([
      d('2026-01-15'),
      d('2026-02-15'),
    ]);
  });

  it('max sınırı uygular', () => {
    const rule = { ...monthly, nextDueDate: d('2025-01-15') };
    const result = dueOccurrences(rule, d('2026-12-01'), 3);
    expect(result).toHaveLength(3);
    expect(result[0]).toEqual(d('2025-01-15'));
    expect(result[2]).toEqual(d('2025-03-15'));
  });

  it('paused kural boş döner', () => {
    const rule = { ...monthly, nextDueDate: d('2026-01-15'), paused: true };
    expect(dueOccurrences(rule, d('2026-03-20'))).toEqual([]);
  });

  it('şablon (frequency null) boş döner', () => {
    const rule = { ...monthly, frequency: null, nextDueDate: null };
    expect(dueOccurrences(rule, d('2026-03-20'))).toEqual([]);
  });

  it('ayda gün yoksa (31) sıkıştırılmış günleri üretir', () => {
    const rule: RecurringRuleLike = {
      frequency: 'monthly',
      dayOfMonth: 31,
      weekday: null,
      monthOfYear: null,
      nextDueDate: d('2026-01-31'),
    };
    expect(dueOccurrences(rule, d('2026-04-02'))).toEqual([
      d('2026-01-31'),
      d('2026-02-28'),
      d('2026-03-31'),
    ]);
  });
});

describe('zaman normalizasyonu (DST/saat kayması)', () => {
  it('nextOccurrence saat bileşenini gün başına normalize eder', () => {
    const after = new Date(2026, 0, 15, 23, 30, 0);
    expect(nextOccurrence(monthly, after)).toEqual(new Date(2026, 1, 15, 0, 0, 0));
  });

  it('firstOccurrence saatli start değerini gün başına normalize eder', () => {
    const start = new Date(2026, 0, 15, 12, 0, 0);
    expect(firstOccurrence(monthly, start)).toEqual(new Date(2026, 0, 15, 0, 0, 0));
  });

  it('dueOccurrences today/nextDueDate saat bileşenlerini yoksayar', () => {
    const rule = { ...monthly, nextDueDate: new Date(2026, 0, 15, 8, 0, 0) };
    const today = new Date(2026, 0, 15, 23, 59, 0);
    expect(dueOccurrences(rule, today)).toEqual([new Date(2026, 0, 15, 0, 0, 0)]);
  });
});
