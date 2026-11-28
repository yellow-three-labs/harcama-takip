import { format, isValid, parseISO } from 'date-fns';

import { assertMinor } from '../domain/money';
import type { TransactionType } from '../domain/types';

/** CSV'ye yazılacak işlem satırı; para her zaman integer kuruş olarak gelir. */
export interface CsvTransactionRow {
  date: Date | string;
  type: TransactionType;
  account: string;
  toAccount?: string | null;
  category: string | null;
  amountMinor: number;
  note: string | null;
}

const BOM = '\uFEFF';
const HEADER = 'Tarih;Tür;Hesap;Kategori;Tutar;Not';

const TYPE_LABELS: Record<TransactionType, string> = {
  income: 'Gelir',
  expense: 'Gider',
  transfer: 'Transfer',
};

function formatDate(value: Date | string): string {
  const date = typeof value === 'string' ? parseISO(value) : value;
  if (!(date instanceof Date) || !isValid(date)) {
    throw new TypeError(`Geçersiz işlem tarihi: ${String(value)}`);
  }
  return format(date, 'dd.MM.yyyy');
}

/** 125075 → "1250,75"; binlik ayıracı ve para simgesi yok. */
function formatAmount(minor: number): string {
  assertMinor(minor, 'Tutar');
  const sign = minor < 0 ? '-' : '';
  const digits = Math.abs(minor).toString().padStart(3, '0');
  return `${sign}${digits.slice(0, -2)},${digits.slice(-2)}`;
}

/** Ayırıcı, tırnak veya satır sonu varsa alanı çift tırnaklar. */
function escapeCell(value: string | null | undefined): string {
  const text = value ?? '';
  return /[;"\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

function categoryFor(row: CsvTransactionRow): string {
  if (row.type === 'transfer' && row.toAccount) {
    return `${row.account} → ${row.toAccount}`;
  }
  return row.category ?? '';
}

/** İşlemleri Excel uyumlu, BOM'lu ve ';' ayırıcılı CSV metnine çevirir. */
export function toTransactionsCsv(rows: readonly CsvTransactionRow[]): string {
  const lines = [HEADER];

  for (const row of rows) {
    const typeLabel = TYPE_LABELS[row.type];
    if (!typeLabel) {
      throw new TypeError(`Bilinmeyen işlem türü: ${String(row.type)}`);
    }

    lines.push(
      [
        escapeCell(formatDate(row.date)),
        escapeCell(typeLabel),
        escapeCell(row.account),
        escapeCell(categoryFor(row)),
        escapeCell(formatAmount(row.amountMinor)),
        escapeCell(row.note),
      ].join(';'),
    );
  }

  return `${BOM}${lines.join('\n')}`;
}
