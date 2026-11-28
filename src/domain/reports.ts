import { format, isValid, parseISO } from 'date-fns';

import { sumMinor } from './money';
import type { LedgerEntry } from './types';

const MONTH_KEY_PATTERN = /^\d{4}-(0[1-9]|1[0-2])$/;

export interface MonthlyTotals {
  incomeMinor: number;
  expenseMinor: number;
}

/** Aylık gelir/gider toplamı; transferler ve silinmiş işlemler hariç. */
export function monthlyTotals(transactions: readonly LedgerEntry[], month: string): MonthlyTotals {
  if (typeof month !== 'string' || !MONTH_KEY_PATTERN.test(month)) {
    throw new TypeError(`Ay anahtarı YYYY-MM biçiminde olmalıdır: ${String(month)}`);
  }

  const incomes: number[] = [];
  const expenses: number[] = [];

  for (const transaction of transactions) {
    if (transaction.type === 'transfer' || transaction.deletedAt) continue;

    const date =
      typeof transaction.date === 'string' ? parseISO(transaction.date) : transaction.date;
    if (!(date instanceof Date) || !isValid(date)) {
      throw new TypeError(`Geçersiz işlem tarihi: ${String(transaction.date)}`);
    }
    if (format(date, 'yyyy-MM') !== month) continue;

    if (transaction.type === 'income') incomes.push(transaction.amountMinor);
    if (transaction.type === 'expense') expenses.push(transaction.amountMinor);
  }

  return { incomeMinor: sumMinor(incomes), expenseMinor: sumMinor(expenses) };
}
