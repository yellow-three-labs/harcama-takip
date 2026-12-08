import { and, eq, inArray, isNull, lte } from 'drizzle-orm';
import { z } from 'zod';

import { dueOccurrences, firstOccurrence, nextOccurrence } from '../../domain/recurring';
import { toUserMessage } from '../../lib/errors';
import type { AppDatabase } from '../client';
import { accounts, recurringRules, transactions, type RecurringRule, type Transaction } from '../schema';
import { newId } from '../uuid';

const baseRuleSchema = z
  .object({
    name: z.string().trim().min(1, 'Kural adı zorunludur').max(80),
    type: z.enum(['income', 'expense', 'transfer']),
    accountId: z.string().min(1),
    toAccountId: z.string().min(1).nullable().optional(),
    categoryId: z.string().nullable().optional(),
    amountMinor: z.number().int().positive('Tutar sıfırdan büyük olmalıdır').nullable().optional(),
    note: z.string().max(240).nullable().optional(),
    frequency: z.enum(['monthly', 'weekly', 'yearly']).nullable().optional(),
    dayOfMonth: z.number().int().min(1).max(31).nullable().optional(),
    weekday: z.number().int().min(0).max(6).nullable().optional(),
    monthOfYear: z.number().int().min(1).max(12).nullable().optional(),
    /** İlk vade tarihi; zamanlamalı kuralda zorunlu, şablonda yok sayılır. */
    nextDueDate: z.coerce.date().nullable().optional(),
    startDate: z.coerce.date().nullable().optional(),
    endDate: z.coerce.date().nullable().optional(),
    paused: z.boolean().optional(),
  })
  .superRefine((value, ctx) => {
    if (value.type === 'transfer') {
      if (!value.toAccountId) {
        ctx.addIssue({ code: 'custom', message: 'Transfer için hedef hesap zorunludur' });
      } else if (value.toAccountId === value.accountId) {
        ctx.addIssue({ code: 'custom', message: 'Transfer kaynak ve hedef hesap aynı olamaz' });
      }
    }

    const freq = value.frequency ?? null;
    if (freq === null) return; // şablon

    if (freq === 'monthly') {
      if (value.dayOfMonth == null) {
        ctx.addIssue({ code: 'custom', message: 'Aylık kural için ayın günü zorunludur' });
      }
    }
    if (freq === 'weekly') {
      if (value.weekday == null) {
        ctx.addIssue({ code: 'custom', message: 'Haftalık kural için haftanın günü zorunludur' });
      }
    }
    if (freq === 'yearly') {
      if (value.dayOfMonth == null) {
        ctx.addIssue({ code: 'custom', message: 'Yıllık kural için gün zorunludur' });
      }
      if (value.monthOfYear == null) {
        ctx.addIssue({ code: 'custom', message: 'Yıllık kural için ay zorunludur' });
      }
    }

    if (value.endDate && value.nextDueDate && value.endDate < value.nextDueDate) {
      // endDate nextDueDate'den önce olabilir mi? pratikte hayır ama engellemeyelim; ilk vade startDate'ten hesaplanır.
    }
  });

export type RecurringRuleInput = z.input<typeof baseRuleSchema>;

function normalizeRuleInput(input: RecurringRuleInput) {
  const values = baseRuleSchema.parse(input);
  const frequency = values.frequency ?? null;
  const scheduled = frequency !== null;

  const start = values.startDate ?? values.nextDueDate ?? new Date();
  let nextDueDate: Date | null = null;
  if (scheduled) {
    // Başlangıç tarihinden itibaren kuralın takvimine hizalı ilk vade.
    nextDueDate = firstOccurrence(
      {
        frequency,
        dayOfMonth: values.dayOfMonth ?? null,
        weekday: values.weekday ?? null,
        monthOfYear: values.monthOfYear ?? null,
      },
      start,
    );
  }

  return {
    name: values.name.trim(),
    type: values.type,
    accountId: values.accountId,
    toAccountId: values.type === 'transfer' ? (values.toAccountId ?? null) : null,
    categoryId: values.type === 'transfer' ? null : (values.categoryId ?? null),
    amountMinor: values.amountMinor ?? null,
    note: values.note?.trim() || null,
    frequency,
    dayOfMonth: frequency === 'weekly' ? null : (values.dayOfMonth ?? null),
    weekday: frequency === 'weekly' ? (values.weekday ?? null) : null,
    monthOfYear: frequency === 'yearly' ? (values.monthOfYear ?? null) : null,
    nextDueDate,
    endDate: values.endDate ?? null,
    paused: values.paused ?? false,
  };
}

export async function createRule(db: AppDatabase, input: RecurringRuleInput): Promise<RecurringRule> {
  const values = normalizeRuleInput(input);
  const [created] = await db
    .insert(recurringRules)
    .values({ id: newId(), ...values })
    .returning();
  return created;
}

export async function updateRule(
  db: AppDatabase,
  id: string,
  input: RecurringRuleInput,
): Promise<RecurringRule> {
  const [current] = await db
    .select()
    .from(recurringRules)
    .where(and(eq(recurringRules.id, id), isNull(recurringRules.deletedAt)));
  if (!current) throw new Error('Tekrarlayan kural bulunamadı');

  const values = normalizeRuleInput(input);

  // Zamanlama değiştiyse nextDueDate'i yeniden hesapla. Sadece tutar/not/ad gibi
  // alanlar değiştiyse mevcut nextDueDate korunur (vade atlamasın).
  const scheduleChanged =
    current.frequency !== values.frequency ||
    current.dayOfMonth !== values.dayOfMonth ||
    current.weekday !== values.weekday ||
    current.monthOfYear !== values.monthOfYear ||
    (current.nextDueDate?.getTime() ?? null) !== (values.nextDueDate?.getTime() ?? null);

  const nextDueDate = values.frequency == null
    ? null
    : scheduleChanged || current.nextDueDate == null
      ? values.nextDueDate
      : current.nextDueDate;

  const [updated] = await db
    .update(recurringRules)
    .set({ ...values, nextDueDate, updatedAt: new Date() })
    .where(eq(recurringRules.id, id))
    .returning();
  return updated;
}

export async function softDeleteRule(db: AppDatabase, id: string, now: Date = new Date()): Promise<void> {
  await db
    .update(recurringRules)
    .set({ deletedAt: now, updatedAt: now })
    .where(and(eq(recurringRules.id, id), isNull(recurringRules.deletedAt)));
}

export async function listRules(db: AppDatabase): Promise<RecurringRule[]> {
  return db
    .select()
    .from(recurringRules)
    .where(isNull(recurringRules.deletedAt))
    .orderBy(recurringRules.createdAt);
}

export async function getRule(db: AppDatabase, id: string): Promise<RecurringRule | null> {
  const [row] = await db
    .select()
    .from(recurringRules)
    .where(and(eq(recurringRules.id, id), isNull(recurringRules.deletedAt)));
  return row ?? null;
}

function isFixedScheduled(rule: RecurringRule): boolean {
  return rule.frequency != null && rule.amountMinor != null && !rule.paused && rule.deletedAt == null;
}

function isVariableScheduled(rule: RecurringRule): boolean {
  return rule.frequency != null && rule.amountMinor == null && !rule.paused && rule.deletedAt == null;
}

async function isAccountUsable(db: AppDatabase, accountId: string): Promise<boolean> {
  const [row] = await db
    .select({ id: accounts.id, deletedAt: accounts.deletedAt, archived: accounts.archived })
    .from(accounts)
    .where(eq(accounts.id, accountId));
  return !!row && row.deletedAt == null && row.archived === false;
}

/**
 * Vadesi gelen sabit tutarlı kurallardan işlem oluşturur. Kural başına tek
 * transaction; aynı çağrı yinelenirse nextDueDate ilerlediği için tekrar oluşturmaz.
 */
export async function processDueRules(
  db: AppDatabase,
  now: Date = new Date(),
): Promise<number> {
  const rules = await db
    .select()
    .from(recurringRules)
    .where(isNull(recurringRules.deletedAt));

  let createdCount = 0;

  for (const rule of rules) {
    if (!isFixedScheduled(rule)) continue;
    if (rule.nextDueDate == null) continue;

    await db.$client.withTransactionAsync(async () => {
      const [fresh] = await db
        .select()
        .from(recurringRules)
        .where(and(eq(recurringRules.id, rule.id), isNull(recurringRules.deletedAt)));
      if (!fresh || !isFixedScheduled(fresh) || fresh.nextDueDate == null) return;

      if (!(await isAccountUsable(db, fresh.accountId))) return;
      if (fresh.type === 'transfer' && fresh.toAccountId) {
        if (!(await isAccountUsable(db, fresh.toAccountId))) return;
      }

      const due = dueOccurrences(fresh, now);
      if (due.length === 0) return;

      for (const date of due) {
        await db.insert(transactions).values({
          id: newId(),
          type: fresh.type,
          accountId: fresh.accountId,
          toAccountId: fresh.type === 'transfer' ? (fresh.toAccountId ?? null) : null,
          amountMinor: fresh.amountMinor!,
          categoryId: fresh.type === 'transfer' ? null : (fresh.categoryId ?? null),
          date,
          note: fresh.note ?? null,
          recurringRuleId: fresh.id,
          currency: fresh.currency ?? 'TRY',
        });
        createdCount += 1;
      }

      const last = due[due.length - 1];
      const next = nextOccurrence(fresh, last);
      await db
        .update(recurringRules)
        .set({ nextDueDate: next, updatedAt: now })
        .where(eq(recurringRules.id, fresh.id));
    });
  }

  return createdCount;
}

/** Vadesi gelmiş değişken tutarlı kurallar (Özet "Bekleyen" listesi). */
export async function pendingRules(db: AppDatabase, now: Date = new Date()): Promise<RecurringRule[]> {
  const rows = await db
    .select()
    .from(recurringRules)
    .where(and(isNull(recurringRules.deletedAt), lte(recurringRules.nextDueDate, now)));
  return rows.filter((r) => isVariableScheduled(r) && r.nextDueDate != null);
}

export type ConfirmPendingInput = {
  amountMinor: number;
  accountId?: string;
  toAccountId?: string | null;
  categoryId?: string | null;
  note?: string | null;
  date?: Date;
};

/** Değişken tutarlı kuralın bir dönemini kullanıcının girdiği tutarla kaydeder ve ilerletir. */
export async function confirmPending(
  db: AppDatabase,
  ruleId: string,
  dueDate: Date,
  input: ConfirmPendingInput,
  now: Date = new Date(),
): Promise<Transaction> {
  if (!Number.isInteger(input.amountMinor) || input.amountMinor <= 0) {
    throw new Error('Tutar sıfırdan büyük olmalıdır');
  }

  let createdId: string | null = null;
  await db.$client.withTransactionAsync(async () => {
    const [rule] = await db
      .select()
      .from(recurringRules)
      .where(and(eq(recurringRules.id, ruleId), isNull(recurringRules.deletedAt)));
    if (!rule) throw new Error('Tekrarlayan kural bulunamadı');
    if (rule.frequency == null || rule.nextDueDate == null) {
      throw new Error('Bu kural zamanlanmış değil');
    }

    const dueDate = rule.nextDueDate;
    const txId = newId();
    await db.insert(transactions).values({
      id: txId,
      type: rule.type,
      accountId: input.accountId ?? rule.accountId,
      toAccountId: rule.type === 'transfer' ? (input.toAccountId ?? rule.toAccountId ?? null) : null,
      amountMinor: input.amountMinor,
      categoryId: rule.type === 'transfer' ? null : (input.categoryId !== undefined ? input.categoryId : (rule.categoryId ?? null)),
      date: input.date ?? dueDate,
      note: input.note !== undefined ? (input.note?.trim() || null) : (rule.note ?? null),
      recurringRuleId: rule.id,
      currency: rule.currency ?? 'TRY',
    });
    createdId = txId;

    const next = nextOccurrence(rule, rule.nextDueDate ?? dueDate);
    await db
      .update(recurringRules)
      .set({ nextDueDate: next, updatedAt: now })
      .where(eq(recurringRules.id, rule.id));
  });

  const [row] = await db.select().from(transactions).where(eq(transactions.id, createdId!));
  return row;
}

/** Değişken tutarlı kuralın bir dönemini işlem oluşturmadan atlar ve ilerletir. */
export async function skipPending(
  db: AppDatabase,
  ruleId: string,
  now: Date = new Date(),
): Promise<void> {
  await db.$client.withTransactionAsync(async () => {
    const [rule] = await db
      .select()
      .from(recurringRules)
      .where(and(eq(recurringRules.id, ruleId), isNull(recurringRules.deletedAt)));
    if (!rule) throw new Error('Tekrarlayan kural bulunamadı');
    if (rule.frequency == null || rule.nextDueDate == null) {
      throw new Error('Bu kural zamanlanmış değil');
    }
    const next = nextOccurrence(rule, rule.nextDueDate);
    await db
      .update(recurringRules)
      .set({ nextDueDate: next, updatedAt: now })
      .where(eq(recurringRules.id, rule.id));
  });
}
