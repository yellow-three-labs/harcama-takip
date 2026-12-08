import { getDaysInMonth, isValid, parseISO, setDate } from 'date-fns';

import { assertMinor, sumMinor } from './money';

export interface InstallmentInput {
  totalMinor: number;
  count: number;
  purchaseDate: Date | string;
  /** 1-31 arası kesim günü; ayda yoksa ayın son günü kullanılır. */
  statementDay: number;
  /** Vade farkı ana tutara eklenmez, ayrı alan olarak dağıtılır. */
  interestMinor?: number;
}

export interface InstallmentItem {
  seq: number;
  amountMinor: number;
  interestMinor: number;
  statementDate: Date;
}

export interface InstallmentReversal {
  seq: number;
  amountMinor: number;
  interestMinor: number;
  statementDate: Date;
}

export interface InstallmentDisplay {
  /** Kalemlerin çoğunluğunda görünen tutar (kuruş artığı ilk taksitede olabilir). */
  amountMinor: number;
  /** İptal ters kayıtları hariç kalan taksit sayısı. */
  count: number;
  hasInterest: boolean;
}

/**
 * İşlem listesindeki "1.000,00 × 6" satırı için veri hazırlar. Kuruş artığı
 * yalnız ilk taksite eklendiğinden ortalama yerine çoğunluk tutarı gösterilir.
 */
export function installmentDisplay(
  items: readonly { amountMinor: number; interestMinor?: number | null }[],
  plan: { count: number; interestMinor?: number | null },
): InstallmentDisplay | null {
  const active = items.filter((item) => item.amountMinor > 0);
  if (active.length === 0) return null;

  const frequencies = new Map<number, number>();
  for (const item of active) {
    frequencies.set(item.amountMinor, (frequencies.get(item.amountMinor) ?? 0) + 1);
  }
  const [amountMinor] = [...frequencies.entries()].sort(
    (left, right) => right[1] - left[1] || left[0] - right[0],
  )[0];

  return {
    amountMinor,
    count: active.length,
    hasInterest:
      (plan.interestMinor ?? 0) > 0 || active.some((item) => (item.interestMinor ?? 0) > 0),
  };
}

function toPurchaseDate(input: Date | string): Date {
  const date = typeof input === 'string' ? parseISO(input) : input instanceof Date ? input : new Date(NaN);
  if (!(date instanceof Date) || !isValid(date)) {
    throw new TypeError('Geçersiz alışveriş tarihi');
  }
  return date;
}

export function statementDate(year: number, monthIndex: number, day: number): Date {
  const firstOfMonth = new Date(year, monthIndex, 1);
  return setDate(firstOfMonth, Math.min(day, getDaysInMonth(firstOfMonth)));
}

/**
 * Kesim günü veya öncesi → o ayın kesimi, sonrası → sonraki ayın kesimi.
 * Ayda o gün yoksa (örneğin 31 + şubat) ayın son günü kullanılır.
 * Taksit planı ve kart ekstresi aynı kuralı kullansın diye dışa açıldı.
 */
export function statementDateFor(date: Date | string, statementDay: number): Date {
  if (!Number.isSafeInteger(statementDay) || statementDay < 1 || statementDay > 31) {
    throw new TypeError(`Kesim günü 1-31 arasında olmalıdır: ${statementDay}`);
  }

  const parsed = typeof date === 'string' ? parseISO(date) : date;
  if (!(parsed instanceof Date) || !isValid(parsed)) {
    throw new TypeError(`Geçersiz tarih: ${String(date)}`);
  }

  const month = new Date(parsed.getFullYear(), parsed.getMonth(), 1);
  if (parsed.getDate() > statementDay) {
    month.setMonth(month.getMonth() + 1);
  }
  return statementDate(month.getFullYear(), month.getMonth(), statementDay);
}

/** Bölünmeyen kuruş artığının tamamı ilk taksite eklenir; toplam korunur. */
function splitEvenly(totalMinor: number, count: number): number[] {
  assertMinor(totalMinor);
  const total = BigInt(totalMinor);
  const pieces = BigInt(count);
  const quotient = total / pieces;
  const remainder = total % pieces;

  return Array.from({ length: count }, (_, index) =>
    Number(quotient) + (index === 0 ? Number(remainder) : 0),
  );
}

export function buildInstallmentSchedule(input: InstallmentInput): InstallmentItem[] {
  const { totalMinor, count, statementDay, interestMinor = 0 } = input;

  if (!Number.isSafeInteger(count) || count < 1) {
    throw new TypeError(`Taksit sayısı pozitif bir tamsayı olmalıdır: ${count}`);
  }
  assertMinor(totalMinor, 'Taksitli tutar');
  if (totalMinor <= 0) {
    throw new TypeError('Taksitli tutar pozitif olmalıdır');
  }
  assertMinor(interestMinor, 'Vade farkı');
  if (interestMinor < 0) {
    throw new TypeError('Vade farkı negatif olamaz');
  }
  if (!Number.isSafeInteger(statementDay) || statementDay < 1 || statementDay > 31) {
    throw new TypeError(`Kesim günü 1-31 arasında olmalıdır: ${statementDay}`);
  }

  const purchaseDate = toPurchaseDate(input.purchaseDate);
  const firstStatementDate = statementDateFor(purchaseDate, statementDay);

  const principals = splitEvenly(totalMinor, count);
  const interests = splitEvenly(interestMinor, count);
  sumMinor(principals);
  sumMinor(interests);

  return principals.map((amountMinor, index) => ({
    seq: index + 1,
    amountMinor,
    interestMinor: interests[index],
    statementDate: statementDate(
      firstStatementDate.getFullYear(),
      firstStatementDate.getMonth() + index,
      statementDay,
    ),
  }));
}

/**
 * Kesim tarihi `today` (dahil) veya öncesine gelmiş pozitif taksit sayısı.
 * Ters kayıtlar negatif tutarlı olduğu için sayılmaz.
 */
export function paidInstallmentCount(
  items: readonly { amountMinor: number; statementDate: Date | string }[],
  today: Date | string = new Date(),
): number {
  const cutoff = typeof today === 'string' ? parseISO(today) : today;
  if (!(cutoff instanceof Date) || !isValid(cutoff)) {
    throw new TypeError(`Geçersiz tarih: ${String(today)}`);
  }

  return items.filter(
    (item) => item.amountMinor > 0 && new Date(item.statementDate).getTime() <= cutoff.getTime(),
  ).length;
}

/** İptal: ödenmemiş taksitler ters kayıtla kapanır, geçmiş değiştirilmez. */
export function cancelInstallmentPlan(
  schedule: readonly InstallmentItem[],
  paidCount: number,
): InstallmentReversal[] {
  if (!Number.isSafeInteger(paidCount) || paidCount < 0) {
    throw new TypeError(`Ödenen taksit sayısı negatif olmayan tamsayı olmalıdır: ${paidCount}`);
  }

  return schedule
    .filter((item) => item.seq > paidCount)
    .map((item) => ({
      seq: item.seq,
      amountMinor: -item.amountMinor,
      interestMinor: -item.interestMinor,
      statementDate: new Date(item.statementDate.getTime()),
    }));
}
