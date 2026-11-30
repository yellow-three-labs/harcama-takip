import {
  addDays,
  addMonths,
  addWeeks,
  format,
  isValid,
  parseISO,
  startOfDay,
  startOfMonth,
  startOfWeek,
} from 'date-fns';

import { sumMinor } from './money';
import type { LedgerEntry } from './types';

const MONTH_KEY_PATTERN = /^\d{4}-(0[1-9]|1[0-2])$/;

export interface MonthlyTotals {
  incomeMinor: number;
  expenseMinor: number;
}

/** Raporlarda kullanılan alt kalem; silinmiş kayıtlar hesaba katılmaz. */
export interface SplitEntry {
  transactionId: string;
  categoryId: string | null;
  amountMinor: number;
  note?: string | null;
  deletedAt?: Date | string | null;
}

/** Taksitli işlemin planına bağlı, raporlarda kullanılan kesim kalemi. */
export interface InstallmentReportItem {
  planId: string;
  amountMinor: number;
  interestMinor?: number | null;
  statementDate: Date | string;
  deletedAt?: Date | string | null;
}

/** Rapor işlemi: kategori ve plan eşlemesi çalışma zamanında gelir. */
export type ReportTransaction = LedgerEntry & {
  id?: string | null;
  categoryId?: string | null;
  installmentPlanId?: string | null;
};

export type ExpandedReportEntry = ReportTransaction & {
  date: Date;
  categoryId: string | null;
  /** Taksit kalemi alt kalem (split) kategorilerini kullanmaz. */
  fromInstallment: boolean;
};

export interface CategoryTotal {
  /** Kategorisiz giderler null altında toplanır. */
  categoryId: string | null;
  /** Integer kuruş; yuvarlama yalnızca yüzdeye uygulanır. */
  amountMinor: number;
  /** Toplam gider içindeki yüzde (2 ondalık). */
  percentage: number;
}

export interface MonthTotal {
  month: string;
  incomeMinor: number;
  expenseMinor: number;
}

/** Çubuk grafiğin dönem birimi: gün, Pazartesi başlangıçlı hafta veya takvim ayı. */
export type PeriodGranularity = 'day' | 'week' | 'month';

export interface PeriodTotal {
  /** Gün/hafta için YYYY-MM-DD (başlangıç günü), ay için YYYY-MM. */
  key: string;
  /** Dönemin yerel saatle başlangıcı (gün 00:00, Pazartesi 00:00, ayın 1'i). */
  start: Date;
  incomeMinor: number;
  expenseMinor: number;
}

function assertMonthKey(month: string): void {
  if (typeof month !== 'string' || !MONTH_KEY_PATTERN.test(month)) {
    throw new TypeError(`Ay anahtarı YYYY-MM biçiminde olmalıdır: ${String(month)}`);
  }
}

function toTransactionDate(value: Date | string): Date {
  const date = typeof value === 'string' ? parseISO(value) : value;
  if (!(date instanceof Date) || !isValid(date)) {
    throw new TypeError(`Geçersiz işlem tarihi: ${String(value)}`);
  }
  return date;
}

function normalizeCategoryId(categoryId: string | null | undefined): string | null {
  return typeof categoryId === 'string' && categoryId.trim() !== '' ? categoryId : null;
}

function normalizePlanId(planId: string | null | undefined): string | null {
  return typeof planId === 'string' && planId.trim() !== '' ? planId : null;
}

/**
 * Taksit planına bağlı işlemi kendi tarihiyle değil, planın silinmemiş kesim
 * kalemleriyle rapor satırlarına dönüştürür. Ters kayıtlar (negatif kalemler)
 * aynı ayın giderini düşürür; silinmiş işlemin kalemleri hiç oluşmaz.
 * Bakiye ve kart ekstresi bu genişletmeyi kullanmaz.
 */
export function expandInstallments(
  transactions: readonly ReportTransaction[],
  installmentItems: readonly InstallmentReportItem[] = [],
): ExpandedReportEntry[] {
  const itemsByPlan = new Map<string, InstallmentReportItem[]>();
  for (const item of installmentItems) {
    if (item.deletedAt) continue;
    const planId = normalizePlanId(item.planId);
    if (!planId) continue;
    const items = itemsByPlan.get(planId) ?? [];
    items.push(item);
    itemsByPlan.set(planId, items);
  }

  const rows: ExpandedReportEntry[] = [];
  for (const transaction of transactions) {
    if (transaction.deletedAt) continue;

    const planId = normalizePlanId(transaction.installmentPlanId);
    if (!planId) {
      rows.push({
        ...transaction,
        date: toTransactionDate(transaction.date),
        categoryId: normalizeCategoryId(transaction.categoryId),
        fromInstallment: false,
      });
      continue;
    }

    for (const item of itemsByPlan.get(planId) ?? []) {
      rows.push({
        ...transaction,
        date: toTransactionDate(item.statementDate),
        amountMinor: sumMinor([item.amountMinor, item.interestMinor ?? 0]),
        categoryId: normalizeCategoryId(transaction.categoryId),
        fromInstallment: true,
      });
    }
  }
  return rows;
}

/** Aylık gelir/gider toplamı; transferler ve silinmiş işlemler hariç. */
export function monthlyTotals(
  transactions: readonly ReportTransaction[],
  month: string,
  installmentItems: readonly InstallmentReportItem[] = [],
): MonthlyTotals {
  assertMonthKey(month);

  const incomes: number[] = [];
  const expenses: number[] = [];

  for (const transaction of expandInstallments(transactions, installmentItems)) {
    if (transaction.type === 'transfer') continue;

    const date = transaction.date;
    if (format(date, 'yyyy-MM') !== month) continue;

    if (transaction.type === 'income') incomes.push(transaction.amountMinor);
    if (transaction.type === 'expense') expenses.push(transaction.amountMinor);
  }

  return { incomeMinor: sumMinor(incomes), expenseMinor: sumMinor(expenses) };
}

/**
 * Kategori bazında gider dağılımı. Bölünmüş işlemlerde yalnızca alt kalemlerin
 * kategorileri sayılır; ana kategori yok sayılır.
 */
export function categoryBreakdown(
  transactions: readonly ReportTransaction[],
  splits: readonly SplitEntry[],
  month: string,
  installmentItems: readonly InstallmentReportItem[] = [],
): CategoryTotal[] {
  assertMonthKey(month);

  const activeSplits = new Map<string, SplitEntry[]>();
  for (const split of splits) {
    if (split.deletedAt) continue;
    const items = activeSplits.get(split.transactionId) ?? [];
    items.push(split);
    activeSplits.set(split.transactionId, items);
  }

  const totals = new Map<string | null, number>();
  const add = (categoryId: string | null, amountMinor: number): void => {
    const key = normalizeCategoryId(categoryId);
    totals.set(key, sumMinor([totals.get(key) ?? 0, amountMinor]));
  };

  for (const transaction of expandInstallments(transactions, installmentItems)) {
    if (transaction.type !== 'expense') continue;
    if (format(transaction.date, 'yyyy-MM') !== month) continue;

    const items =
      !transaction.fromInstallment && typeof transaction.id === 'string'
        ? activeSplits.get(transaction.id)
        : undefined;
    if (items && items.length > 0) {
      for (const split of items) add(split.categoryId ?? null, split.amountMinor);
    } else {
      add(transaction.categoryId, transaction.amountMinor);
    }
  }

  const total = sumMinor([...totals.values()]);
  if (total === 0) return [];

  return [...totals.entries()]
    .map(([categoryId, amountMinor]) => ({
      categoryId,
      amountMinor,
      percentage: Math.round((amountMinor / total) * 10000) / 100,
    }))
    .sort((left, right) => right.amountMinor - left.amountMinor);
}

function startOfPeriod(date: Date, granularity: PeriodGranularity): Date {
  if (granularity === 'day') return startOfDay(date);
  if (granularity === 'week') return startOfWeek(date, { weekStartsOn: 1 });
  return startOfMonth(date);
}

function shiftPeriod(date: Date, granularity: PeriodGranularity, amount: number): Date {
  if (granularity === 'day') return addDays(date, amount);
  if (granularity === 'week') return addWeeks(date, amount);
  return addMonths(date, amount);
}

function periodKey(date: Date, granularity: PeriodGranularity): string {
  if (granularity === 'month') return format(date, 'yyyy-MM');
  return format(startOfPeriod(date, granularity), 'yyyy-MM-dd');
}

/**
 * Bitiş dönemi dahil geriye doğru `count` dönemin gelir/gider toplamı.
 * Gün yerel gece yarısında, hafta Pazartesi, ayın 1'inde başlar; transferler ve
 * silinmişler sayılmaz, taksitler kesim tarihlerine yazılır (eskiden yeniye).
 */
export function periodTotals(
  transactions: readonly ReportTransaction[],
  granularity: PeriodGranularity,
  endDate: Date,
  count: number,
  installmentItems: readonly InstallmentReportItem[] = [],
): PeriodTotal[] {
  if (!(endDate instanceof Date) || !isValid(endDate)) {
    throw new TypeError(`Geçersiz bitiş tarihi: ${String(endDate)}`);
  }
  if (!Number.isSafeInteger(count) || count < 1) {
    throw new TypeError(`Dönem sayısı pozitif bir tamsayı olmalıdır: ${String(count)}`);
  }

  const lastStart = startOfPeriod(endDate, granularity);
  const starts = Array.from({ length: count }, (_, index) =>
    shiftPeriod(lastStart, granularity, index - (count - 1)),
  );

  const buckets = new Map<string, { incomes: number[]; expenses: number[] }>();
  for (const start of starts) buckets.set(periodKey(start, granularity), { incomes: [], expenses: [] });

  for (const transaction of expandInstallments(transactions, installmentItems)) {
    if (transaction.type === 'transfer') continue;

    const bucket = buckets.get(periodKey(transaction.date, granularity));
    if (!bucket) continue;

    if (transaction.type === 'income') bucket.incomes.push(transaction.amountMinor);
    if (transaction.type === 'expense') bucket.expenses.push(transaction.amountMinor);
  }

  return starts.map((start) => {
    const key = periodKey(start, granularity);
    const bucket = buckets.get(key)!;
    return {
      key,
      start,
      incomeMinor: sumMinor(bucket.incomes),
      expenseMinor: sumMinor(bucket.expenses),
    };
  });
}

/** Bitiş ayı dahil geriye doğru count ayın gelir/gider toplamı (eskiden yeniye). */
export function lastMonthsTotals(
  transactions: readonly ReportTransaction[],
  endMonth: string,
  count: number,
  installmentItems: readonly InstallmentReportItem[] = [],
): MonthTotal[] {
  assertMonthKey(endMonth);
  if (!Number.isSafeInteger(count) || count < 1) {
    throw new TypeError(`Ay sayısı pozitif bir tamsayı olmalıdır: ${String(count)}`);
  }

  // parseISO yerine yerel takvimle ay başı üretilir; UTC kayması ay anahtarını değiştirmez.
  const [yearText, monthText] = endMonth.split('-');
  const firstOfEndMonth = new Date(Number(yearText), Number(monthText) - 1, 1);

  return periodTotals(transactions, 'month', firstOfEndMonth, count, installmentItems).map(
    ({ key, incomeMinor, expenseMinor }) => ({ month: key, incomeMinor, expenseMinor }),
  );
}
