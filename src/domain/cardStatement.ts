import { isValid, parseISO, startOfDay } from 'date-fns';

import { statementDateFor } from './installments';
import { assertMinor, sumMinor } from './money';
import type { LedgerEntry } from './types';

/**
 * Tek bir kredi kartı hesabına ait, taksit planına bağlı olmayan giderler.
 * LedgerEntry ile uyumludur; tip alanı isteğe bağlıdır çünkü çağıran taraf
 * zaten yalnızca giderleri geçirir.
 */
export interface CardStatementExpense extends Omit<LedgerEntry, 'type'> {
  id?: string;
  type?: 'expense';
  /** Dolaysa alışveriş taksitlidir; ana kayıt taksitlerle çift sayılmaz. */
  installmentPlanId?: string | null;
}

/** Ödenmemiş bir taksit kalemi; kesim tarihi plandan gelir. */
export interface InstallmentCharge {
  seq: number;
  amountMinor: number;
  interestMinor: number;
  statementDate: Date | string;
}

/** Karta yapılan transfer (to_account_id = kart). */
export interface CardPayment {
  date: Date | string;
  amountMinor: number;
}

export interface CardStatementInput {
  statementDay: number;
  limitMinor: number;
  today: Date | string;
  expenses: readonly CardStatementExpense[];
  installmentItems: readonly InstallmentCharge[];
  payments: readonly CardPayment[];
}

export interface CardStatementSummary {
  /** Bugün itibarıyla aktif/gelecek kesim tarihi. */
  currentStatementDate: Date;
  /** Bu kesim tarihine kadar (dahil) giren net borç. */
  currentPeriodMinor: number;
  /** Kesim tarihinden sonraki net borç; ödemeler negatif bırakabilir. */
  nextPeriodMinor: number;
  /** Limit - tüm ödenmemiş borç; aşımda negatif, sıfıra kırpılmaz. */
  availableLimitMinor: number;
}

function toStatementDateInput(value: Date | string, label: string): Date {
  const date =
    typeof value === 'string' ? parseISO(value) : value instanceof Date ? value : new Date(NaN);
  if (!(date instanceof Date) || !isValid(date)) {
    throw new TypeError(`Geçersiz ${label}: ${String(value)}`);
  }
  // Kesim gününde saat farkı önemli değildir; takvim günü karşılaştırılır.
  return startOfDay(date);
}

/**
 * Kart ekstresi özeti: iki dönemin borcu ve tüm ödenmemiş borç üzerinden limit.
 * Taksitli alışverişin transactions kaydı verilmiş olsa bile yalnızca taksit
 * kalemleri borca dahil edilir.
 */
export function cardStatementSummary(input: CardStatementInput): CardStatementSummary {
  assertMinor(input.limitMinor, 'Kredi limiti');

  const currentStatementDate = statementDateFor(input.today, input.statementDay);
  const cutoff = currentStatementDate.getTime();
  const currentAmounts: number[] = [];
  const nextAmounts: number[] = [];
  const unpaidAmounts: number[] = [];

  const classify = (date: Date, amountMinor: number): void => {
    if (date.getTime() <= cutoff) {
      currentAmounts.push(amountMinor);
    } else {
      nextAmounts.push(amountMinor);
    }
    unpaidAmounts.push(amountMinor);
  };

  for (const expense of input.expenses) {
    if (expense.deletedAt || expense.installmentPlanId) continue;
    if (expense.type !== undefined && expense.type !== 'expense') continue;
    assertMinor(expense.amountMinor, 'Gider tutarı');
    classify(toStatementDateInput(expense.date, 'gider tarihi'), expense.amountMinor);
  }

  for (const item of input.installmentItems) {
    assertMinor(item.amountMinor, 'Taksit tutarı');
    assertMinor(item.interestMinor, 'Vade farkı');
    const charge = sumMinor([item.amountMinor, item.interestMinor]);
    classify(toStatementDateInput(item.statementDate, 'taksit kesim tarihi'), charge);
  }

  for (const payment of input.payments) {
    assertMinor(payment.amountMinor, 'Ödeme tutarı');
    classify(toStatementDateInput(payment.date, 'ödeme tarihi'), -payment.amountMinor);
  }

  return {
    currentStatementDate,
    currentPeriodMinor: sumMinor(currentAmounts),
    nextPeriodMinor: sumMinor(nextAmounts),
    availableLimitMinor: sumMinor([input.limitMinor, -sumMinor(unpaidAmounts)]),
  };
}
