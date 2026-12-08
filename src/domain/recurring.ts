import { addDays, addMonths, getDay, isValid, parseISO, startOfDay } from 'date-fns';

import { statementDate } from './installments';

export type RecurringFrequency = 'monthly' | 'weekly' | 'yearly';

export interface RecurringRuleLike {
  frequency: RecurringFrequency | null;
  dayOfMonth?: number | null;
  weekday?: number | null;
  monthOfYear?: number | null;
  nextDueDate?: Date | string | null;
  endDate?: Date | string | null;
  paused?: boolean;
}

function toDate(value: Date | string): Date {
  const date = typeof value === 'string' ? parseISO(value) : value;
  if (!(date instanceof Date) || !isValid(date)) {
    throw new TypeError(`Geçersiz tarih: ${String(value)}`);
  }
  return startOfDay(date);
}

function requireFrequency(rule: RecurringRuleLike): RecurringFrequency {
  if (rule.frequency !== 'monthly' && rule.frequency !== 'weekly' && rule.frequency !== 'yearly') {
    throw new TypeError('Tekrarlayan kuralın sıklığı geçersiz');
  }
  return rule.frequency;
}

function monthlyDate(year: number, monthIndex: number, dayOfMonth: number): Date {
  return startOfDay(statementDate(year, monthIndex, dayOfMonth));
}

function yearlyDate(year: number, monthOfYear: number, dayOfMonth: number): Date {
  // monthOfYear 1-12 (insan), Date ayı 0-11
  return monthlyDate(year, monthOfYear - 1, dayOfMonth);
}

function nextMonthly(after: Date, dayOfMonth: number): Date {
  const base = startOfDay(after);
  return monthlyDate(base.getFullYear(), base.getMonth() + 1, dayOfMonth);
}

function nextWeekly(after: Date): Date {
  return startOfDay(addDays(startOfDay(after), 7));
}

function nextYearly(after: Date, monthOfYear: number, dayOfMonth: number): Date {
  const base = startOfDay(after);
  return yearlyDate(base.getFullYear() + 1, monthOfYear, dayOfMonth);
}

/** Verilen tarihten (dahil değil) sonraki planlı gerçekleşme. */
export function nextOccurrence(rule: RecurringRuleLike, after: Date): Date {
  const frequency = requireFrequency(rule);
  const ref = startOfDay(after);

  if (frequency === 'weekly') {
    return nextWeekly(ref);
  }

  const dayOfMonth = rule.dayOfMonth;
  if (typeof dayOfMonth !== 'number' || !Number.isInteger(dayOfMonth) || dayOfMonth < 1 || dayOfMonth > 31) {
    throw new TypeError('Aylık/yıllık kural için geçerli gün zorunludur');
  }

  if (frequency === 'monthly') {
    return nextMonthly(ref, dayOfMonth);
  }

  const monthOfYear = rule.monthOfYear;
  if (typeof monthOfYear !== 'number' || !Number.isInteger(monthOfYear) || monthOfYear < 1 || monthOfYear > 12) {
    throw new TypeError('Yıllık kural için geçerli ay zorunludur');
  }
  return nextYearly(ref, monthOfYear, dayOfMonth);
}

/** Başlangıç tarihinden (dahil) itibaren ilk planlı gerçekleşme. */
export function firstOccurrence(rule: RecurringRuleLike, start: Date): Date {
  const frequency = requireFrequency(rule);
  const s = startOfDay(start);

  if (frequency === 'weekly') {
    const weekday = rule.weekday;
    if (typeof weekday !== 'number' || !Number.isInteger(weekday) || weekday < 0 || weekday > 6) {
      throw new TypeError('Haftalık kural için geçerli haftanın günü zorunludur');
    }
    const diff = (weekday - getDay(s) + 7) % 7;
    return startOfDay(addDays(s, diff));
  }

  const dayOfMonth = rule.dayOfMonth;
  if (typeof dayOfMonth !== 'number' || !Number.isInteger(dayOfMonth) || dayOfMonth < 1 || dayOfMonth > 31) {
    throw new TypeError('Aylık/yıllık kural için geçerli gün zorunludur');
  }

  if (frequency === 'monthly') {
    const candidate = monthlyDate(s.getFullYear(), s.getMonth(), dayOfMonth);
    if (candidate.getTime() >= s.getTime()) return candidate;
    return monthlyDate(s.getFullYear(), s.getMonth() + 1, dayOfMonth);
  }

  const monthOfYear = rule.monthOfYear;
  if (typeof monthOfYear !== 'number' || !Number.isInteger(monthOfYear) || monthOfYear < 1 || monthOfYear > 12) {
    throw new TypeError('Yıllık kural için geçerli ay zorunludur');
  }
  const candidate = yearlyDate(s.getFullYear(), monthOfYear, dayOfMonth);
  if (candidate.getTime() >= s.getTime()) return candidate;
  return yearlyDate(s.getFullYear() + 1, monthOfYear, dayOfMonth);
}

/**
 * Vadesi gelmiş (nextDueDate <= today) tüm dönemleri döndürür. Telefon günlerce
 * açılmadıysa geriye dönük yakalar. endDate sonrası ve max sınırı uygulanır.
 */
export function dueOccurrences(rule: RecurringRuleLike, today: Date, max = 24): Date[] {
  if (rule.paused) return [];
  if (!rule.frequency) return [];
  if (rule.nextDueDate == null) return [];

  const t = startOfDay(today);
  const end = rule.endDate != null ? toDate(rule.endDate) : null;
  let cursor = toDate(rule.nextDueDate);
  const out: Date[] = [];

  while (cursor.getTime() <= t.getTime()) {
    if (end && cursor.getTime() > end.getTime()) break;
    out.push(cursor);
    if (out.length >= max) break;
    const next = nextOccurrence(rule, cursor);
    if (next.getTime() <= cursor.getTime()) break; // güvenlik: ilerleme yoksa dur
    cursor = next;
  }

  return out;
}
