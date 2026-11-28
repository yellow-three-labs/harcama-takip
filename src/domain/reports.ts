import { format, isValid, parseISO } from 'date-fns';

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

/** İşlem kayıtları çalışma zamanında id ve kategori de taşır. */
type CategorizedEntry = LedgerEntry & { id?: string | null; categoryId?: string | null };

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

/** Aylık gelir/gider toplamı; transferler ve silinmiş işlemler hariç. */
export function monthlyTotals(transactions: readonly LedgerEntry[], month: string): MonthlyTotals {
  assertMonthKey(month);

  const incomes: number[] = [];
  const expenses: number[] = [];

  for (const transaction of transactions) {
    if (transaction.type === 'transfer' || transaction.deletedAt) continue;

    const date = toTransactionDate(transaction.date);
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
  transactions: readonly LedgerEntry[],
  splits: readonly SplitEntry[],
  month: string,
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

  for (const rawTransaction of transactions) {
    const transaction = rawTransaction as CategorizedEntry;
    if (transaction.type !== 'expense' || transaction.deletedAt) continue;
    if (format(toTransactionDate(transaction.date), 'yyyy-MM') !== month) continue;

    const items =
      typeof transaction.id === 'string' ? activeSplits.get(transaction.id) : undefined;
    if (items && items.length > 0) {
      for (const split of items) add(split.categoryId ?? null, split.amountMinor);
    } else {
      add(transaction.categoryId ?? null, transaction.amountMinor);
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

/** Bitiş ayı dahil geriye doğru count ayın gelir/gider toplamı (eskiden yeniye). */
export function lastMonthsTotals(
  transactions: readonly LedgerEntry[],
  endMonth: string,
  count: number,
): MonthTotal[] {
  assertMonthKey(endMonth);
  if (!Number.isSafeInteger(count) || count < 1) {
    throw new TypeError(`Ay sayısı pozitif bir tamsayı olmalıdır: ${String(count)}`);
  }

  // parseISO yerine yerel takvimle ay başı üretilir; UTC kayması ay anahtarını değiştirmez.
  const [yearText, monthText] = endMonth.split('-');
  const firstOfEndMonth = new Date(0, Number(monthText) - 1, 1);
  firstOfEndMonth.setFullYear(Number(yearText));

  const months = Array.from({ length: count }, (_, index) => {
    const date = new Date(firstOfEndMonth.getTime());
    date.setMonth(date.getMonth() - (count - 1 - index));
    return format(date, 'yyyy-MM');
  });

  const buckets = new Map<string, { incomes: number[]; expenses: number[] }>();
  for (const month of months) buckets.set(month, { incomes: [], expenses: [] });

  for (const transaction of transactions) {
    if (transaction.type === 'transfer' || transaction.deletedAt) continue;

    const month = format(toTransactionDate(transaction.date), 'yyyy-MM');
    const bucket = buckets.get(month);
    if (!bucket) continue;

    if (transaction.type === 'income') bucket.incomes.push(transaction.amountMinor);
    if (transaction.type === 'expense') bucket.expenses.push(transaction.amountMinor);
  }

  return months.map((month) => {
    const bucket = buckets.get(month)!;
    return {
      month,
      incomeMinor: sumMinor(bucket.incomes),
      expenseMinor: sumMinor(bucket.expenses),
    };
  });
}
