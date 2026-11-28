import { and, eq, isNull } from 'drizzle-orm';
import { z } from 'zod';

import { buildInstallmentSchedule } from '../../domain/installments';
import { validateSplits } from '../../domain/splits';
import type { AppDatabase } from '../client';
import {
  installmentItems,
  installmentPlans,
  transactionSplits,
  transactions,
  type Transaction,
} from '../schema';
import { newId } from '../uuid';

const splitSchema = z.object({
  categoryId: z.string().nullable().optional(),
  amountMinor: z.number().int().positive(),
  note: z.string().nullable().optional(),
});

const installmentSchema = z.object({
  count: z.number().int().min(1).max(60),
  interestMinor: z.number().int().nonnegative().default(0),
  statementDay: z.number().int().min(1).max(31),
});

export const transactionInputSchema = z
  .object({
    type: z.enum(['income', 'expense', 'transfer']),
    accountId: z.string().min(1),
    toAccountId: z.string().min(1).nullable().optional(),
    amountMinor: z.number().int().positive(),
    categoryId: z.string().nullable().optional(),
    date: z.coerce.date().optional(),
    note: z.string().nullable().optional(),
    splits: z.array(splitSchema).nullable().optional(),
    installment: installmentSchema.nullable().optional(),
  })
  .superRefine((value, context) => {
    if (value.type === 'transfer') {
      if (!value.toAccountId) {
        context.addIssue({ code: 'custom', message: 'Transfer için hedef hesap zorunludur' });
      } else if (value.toAccountId === value.accountId) {
        context.addIssue({ code: 'custom', message: 'Transfer kaynak ve hedef hesap aynı olamaz' });
      }
    }
    if (value.splits?.length) {
      const sum = value.splits.reduce((total, split) => total + split.amountMinor, 0);
      if (sum !== value.amountMinor) {
        context.addIssue({ code: 'custom', message: 'Alt kalemlerin toplamı ana tutara eşit olmalıdır' });
      }
    }
  });

export type TransactionInput = z.input<typeof transactionInputSchema>;

/** Ham SQL ile, tüm alt kalemler eklendikten sonra kesin toplam eşitliğini doğrular. */
function assertSplitTotal(sqlite: AppDatabase['$client'], transactionId: string): void {
  const row = sqlite.getFirstSync<{ difference: number }>(
    `SELECT COALESCE((
      SELECT SUM(amount_minor) FROM transaction_splits
      WHERE transaction_id = ? AND deleted_at IS NULL
    ), 0) - (
      SELECT amount_minor FROM transactions WHERE id = ? AND deleted_at IS NULL
    ) AS difference`,
    transactionId,
    transactionId,
  );
  if (!row || row.difference !== 0) {
    throw new Error('Alt kalemlerin toplamı ana tutara eşit olmalıdır');
  }
}

/**
 * Taksitli/split'li işlem tek SQLite transaction'ında yazılır; biri başarısız olursa hiçbiri kalmaz.
 */
export async function createTransaction(
  db: AppDatabase,
  input: TransactionInput,
): Promise<Transaction> {
  const values = transactionInputSchema.parse(input);
  const id = newId();
  const date = values.date ?? new Date();

  await db.$client.withTransactionAsync(async () => {
    await db.insert(transactions).values({
      id,
      type: values.type,
      accountId: values.accountId,
      toAccountId: values.toAccountId ?? null,
      amountMinor: values.amountMinor,
      categoryId: values.categoryId ?? null,
      date,
      note: values.note ?? null,
    });

    if (values.splits?.length) {
      validateSplits(
        values.amountMinor,
        values.splits.map((split) => ({ amountMinor: split.amountMinor })),
      );
      await db.insert(transactionSplits).values(
        values.splits.map((split) => ({
          id: newId(),
          transactionId: id,
          categoryId: split.categoryId ?? null,
          amountMinor: split.amountMinor,
          note: split.note ?? null,
        })),
      );
      assertSplitTotal(db.$client, id);
    }

    if (values.installment) {
      const schedule = buildInstallmentSchedule({
        totalMinor: values.amountMinor,
        count: values.installment.count,
        interestMinor: values.installment.interestMinor,
        statementDay: values.installment.statementDay,
        purchaseDate: date,
      });
      const planId = newId();
      await db.insert(installmentPlans).values({
        id: planId,
        accountId: values.accountId,
        totalMinor: values.amountMinor,
        count: values.installment.count,
        interestMinor: values.installment.interestMinor,
        firstStatementDate: schedule[0].statementDate,
      });
      await db.insert(installmentItems).values(
        schedule.map((item) => ({
          id: newId(),
          planId,
          seq: item.seq,
          amountMinor: item.amountMinor,
          interestMinor: item.interestMinor,
          statementDate: item.statementDate,
        })),
      );
      await db
        .update(transactions)
        .set({ installmentPlanId: planId })
        .where(eq(transactions.id, id));
    }
  });

  const [created] = await db.select().from(transactions).where(eq(transactions.id, id));
  return created;
}

export async function listTransactions(
  db: AppDatabase,
  accountId?: string,
): Promise<Transaction[]> {
  return db
    .select()
    .from(transactions)
    .where(
      accountId
        ? and(isNull(transactions.deletedAt), eq(transactions.accountId, accountId))
        : isNull(transactions.deletedAt),
    )
    .orderBy(transactions.date);
}

export async function softDeleteTransaction(db: AppDatabase, id: string): Promise<void> {
  await db
    .update(transactions)
    .set({ deletedAt: new Date() })
    .where(and(eq(transactions.id, id), isNull(transactions.deletedAt)));
}
