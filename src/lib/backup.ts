import { isValid, parseISO } from 'date-fns';
import { z } from 'zod';

import type {
  Account,
  Category,
  InstallmentItemRow,
  InstallmentPlan,
  RecurringRule,
  Transaction,
} from '../db/schema';

import { toUserMessage } from './errors';

type TransactionSplit = typeof import('../db/schema').transactionSplits.$inferSelect;
type AccountInsert = typeof import('../db/schema').accounts.$inferInsert;
type InstallmentPlanInsert = typeof import('../db/schema').installmentPlans.$inferInsert;
type RecurringRuleInsert = typeof import('../db/schema').recurringRules.$inferInsert;

/** Tablo satırındaki Date alanlarını JSON'da ISO metne çevirir. */
type Serialized<T> = {
  [K in keyof T]: T[K] extends Date
    ? string
    : T[K] extends Date | null
      ? string | null
      : T[K];
};

/** Veritabanından gelen satırlar; tarih alanları Date olarak kalır. */
export interface BackupData {
  accounts: readonly Account[];
  categories: readonly Category[];
  transactions: readonly Transaction[];
  transactionSplits: readonly TransactionSplit[];
  installmentPlans: readonly InstallmentPlan[];
  installmentItems: readonly InstallmentItemRow[];
  recurringRules: readonly RecurringRule[];
}

/** JSON'a hazır yedek; tüm tarih alanları ISO metindir. */
export interface BackupSnapshot {
  format: 'harcama-takip-backup';
  version: 1;
  exportedAt: string;
  accounts: Serialized<Account>[];
  categories: Serialized<Category>[];
  transactions: Serialized<Transaction>[];
  transactionSplits: Serialized<TransactionSplit>[];
  installmentPlans: Serialized<InstallmentPlan>[];
  installmentItems: Serialized<InstallmentItemRow>[];
  recurringRules: Serialized<RecurringRule>[];
}

export type SerializedBackup = BackupSnapshot;

const BACKUP_FORMAT = 'harcama-takip-backup' as const;
const BACKUP_VERSION = 1 as const;

const id = z.string().min(1);
const minor = z.number().int();
const isoDate = z.string().refine((value) => isValid(parseISO(value)), {
  message: 'Geçersiz ISO tarih',
});
const timestamps = {
  createdAt: isoDate,
  updatedAt: isoDate,
  deletedAt: isoDate.nullable(),
};

const accountSchema = z.object({
  id,
  name: z.string(),
  type: z.enum(['cash', 'bank', 'credit_card', 'person']),
  currency: z.string(),
  openingBalanceMinor: minor,
  // Eski yedeklerde bu alan yoktur; null olarak geri yüklenebilmelidir.
  openingDate: isoDate.nullable().default(null),
  note: z.string().nullable().default(null),
  statementDay: minor.nullable(),
  dueDay: minor.nullable(),
  creditLimitMinor: minor.nullable(),
  archived: z.boolean(),
  ...timestamps,
});

const categorySchema = z.object({
  id,
  name: z.string(),
  kind: z.enum(['income', 'expense']),
  parentId: z.string().nullable(),
  icon: z.string().nullable(),
  color: z.string().nullable(),
  currency: z.string(),
  ...timestamps,
});

const transactionSchema = z.object({
  id,
  type: z.enum(['income', 'expense', 'transfer']),
  accountId: id,
  toAccountId: z.string().nullable(),
  amountMinor: minor,
  categoryId: z.string().nullable(),
  date: isoDate,
  note: z.string().nullable(),
  debtKind: z
    .enum(['lend', 'borrow', 'payment_received', 'payment_made'])
    .nullable()
    .default(null),
  installmentPlanId: z.string().nullable(),
  // Eski yedeklerde bu alan yoktur; nakit iadesiz olarak geri yüklenir.
  parentTransactionId: z.string().nullable().default(null),
  // Eski yedeklerde bu alan yoktur; kuralsız işlem olarak geri yüklenir.
  recurringRuleId: z.string().nullable().default(null),
  currency: z.string(),
  ...timestamps,
});

const splitSchema = z.object({
  id,
  transactionId: id,
  categoryId: z.string().nullable(),
  amountMinor: minor,
  note: z.string().nullable(),
  currency: z.string(),
  ...timestamps,
});

const planSchema = z.object({
  id,
  accountId: id,
  totalMinor: minor,
  count: minor,
  interestMinor: minor,
  firstStatementDate: isoDate,
  // Eski yedeklerde bu alan yoktur; null olarak geri yüklenebilmelidir.
  cancelledAt: isoDate.nullable().default(null),
  currency: z.string(),
  ...timestamps,
});

const itemSchema = z.object({
  id,
  planId: id,
  seq: minor,
  amountMinor: minor,
  interestMinor: minor,
  statementDate: isoDate,
  currency: z.string(),
  ...timestamps,
});

const recurringRuleSchema = z.object({
  id,
  name: z.string(),
  type: z.enum(['income', 'expense', 'transfer']),
  accountId: id,
  toAccountId: z.string().nullable().default(null),
  categoryId: z.string().nullable().default(null),
  amountMinor: minor.nullable().default(null),
  note: z.string().nullable().default(null),
  frequency: z.enum(['monthly', 'weekly', 'yearly']).nullable().default(null),
  dayOfMonth: minor.nullable().default(null),
  weekday: minor.nullable().default(null),
  monthOfYear: minor.nullable().default(null),
  nextDueDate: isoDate.nullable().default(null),
  endDate: isoDate.nullable().default(null),
  paused: z.boolean().default(false),
  currency: z.string(),
  ...timestamps,
});

const backupSchema = z.object({
  format: z.literal(BACKUP_FORMAT),
  version: z.literal(BACKUP_VERSION),
  exportedAt: isoDate,
  accounts: z.array(accountSchema),
  categories: z.array(categorySchema),
  transactions: z.array(transactionSchema),
  transactionSplits: z.array(splitSchema),
  installmentPlans: z.array(planSchema),
  installmentItems: z.array(itemSchema),
  // Eski yedeklerde bu alan yoktur; boş liste olarak geri yüklenir.
  recurringRules: z.array(recurringRuleSchema).default([]),
});

/** Satırdaki tüm Date değerlerini ISO metne çevirir; diğer alanları olduğu gibi bırakır. */
function serializeRow<T>(row: T): Serialized<T> {
  const result: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(row as Record<string, unknown>)) {
    result[key] = value instanceof Date ? value.toISOString() : value;
  }
  return result as Serialized<T>;
}

/** Veritabanı satırlarını JSON'a yazılabilir, sürümlü yedek nesnesine dönüştürür. */
export function serializeBackup(data: BackupData, exportedAt: Date = new Date()): BackupSnapshot {
  return {
    format: BACKUP_FORMAT,
    version: BACKUP_VERSION,
    exportedAt: exportedAt.toISOString(),
    accounts: data.accounts.map(serializeRow),
    categories: data.categories.map(serializeRow),
    transactions: data.transactions.map(serializeRow),
    transactionSplits: data.transactionSplits.map(serializeRow),
    installmentPlans: data.installmentPlans.map(serializeRow),
    installmentItems: data.installmentItems.map(serializeRow),
    recurringRules: data.recurringRules.map(serializeRow),
  };
}

function envelopeValue(raw: unknown, key: 'format' | 'version'): unknown {
  if (typeof raw !== 'object' || raw === null) return undefined;
  return (raw as Record<string, unknown>)[key];
}

/** Yedek metnini Zod ile doğrular; tarihleri Date'e çevirmeden döndürür. */
export function parseBackup(json: string): BackupSnapshot {
  let raw: unknown;
  try {
    raw = JSON.parse(json);
  } catch {
    throw new Error('Yedek dosyası geçerli JSON değil');
  }

  const result = backupSchema.safeParse(raw);
  if (!result.success) {
    const issues = result.error.issues;
    if (issues.some((issue) => issue.path[0] === 'format')) {
      throw new Error(`Bilinmeyen yedek formatı: ${String(envelopeValue(raw, 'format'))}`);
    }
    if (issues.some((issue) => issue.path[0] === 'version')) {
      throw new Error(`Desteklenmeyen yedek sürümü: ${String(envelopeValue(raw, 'version'))}`);
    }
    throw new Error(`Geçersiz yedek verisi: ${toUserMessage(result.error)}`);
  }

  return result.data;
}

/** Yedekteki ISO tarih metnini Date'e çevirir; bozuksa Türkçe hata fırlatır. */
function backupDate(value: string): Date {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    throw new Error(`Geçersiz yedek tarihi: ${value}`);
  }
  return date;
}

/**
 * Yedekteki bir hesap satırını veritabanına yazılacak değere çevirir.
 * `openingDate` (eski borç tarihi) dahil tüm alanlar taşınır; alan yoksa null kalır.
 */
export function accountInsertFromBackup(row: Serialized<Account>): AccountInsert {
  return {
    id: row.id,
    name: row.name,
    type: row.type,
    currency: row.currency,
    openingBalanceMinor: row.openingBalanceMinor,
    openingDate: row.openingDate ? backupDate(row.openingDate) : null,
    note: row.note ?? null,
    statementDay: row.statementDay,
    dueDay: row.dueDay,
    creditLimitMinor: row.creditLimitMinor,
    archived: row.archived,
    createdAt: backupDate(row.createdAt),
    updatedAt: backupDate(row.updatedAt),
    deletedAt: row.deletedAt ? backupDate(row.deletedAt) : null,
  };
}

/**
 * Taksit planı satırını veritabanına yazılacak değere çevirir. İade işareti
 * (`cancelledAt`) eski yedeklerde yoksa null kalır; kolon yokluğu hata vermez.
 */
export function installmentPlanInsertFromBackup(
  row: Serialized<InstallmentPlan>,
): InstallmentPlanInsert {
  return {
    id: row.id,
    accountId: row.accountId,
    totalMinor: row.totalMinor,
    count: row.count,
    interestMinor: row.interestMinor,
    firstStatementDate: backupDate(row.firstStatementDate),
    cancelledAt: row.cancelledAt ? backupDate(row.cancelledAt) : null,
    currency: row.currency,
    createdAt: backupDate(row.createdAt),
    updatedAt: backupDate(row.updatedAt),
    deletedAt: row.deletedAt ? backupDate(row.deletedAt) : null,
  };
}

/** Tekrarlayan kural satırını veritabanına yazılacak değere çevirir. */
export function recurringRuleInsertFromBackup(
  row: Serialized<RecurringRule>,
): RecurringRuleInsert {
  return {
    id: row.id,
    name: row.name,
    type: row.type,
    accountId: row.accountId,
    toAccountId: row.toAccountId ?? null,
    categoryId: row.categoryId ?? null,
    amountMinor: row.amountMinor ?? null,
    note: row.note ?? null,
    frequency: row.frequency ?? null,
    dayOfMonth: row.dayOfMonth ?? null,
    weekday: row.weekday ?? null,
    monthOfYear: row.monthOfYear ?? null,
    nextDueDate: row.nextDueDate ? backupDate(row.nextDueDate) : null,
    endDate: row.endDate ? backupDate(row.endDate) : null,
    paused: row.paused ?? false,
    currency: row.currency,
    createdAt: backupDate(row.createdAt),
    updatedAt: backupDate(row.updatedAt),
    deletedAt: row.deletedAt ? backupDate(row.deletedAt) : null,
  };
}
