import { and, eq, isNull } from 'drizzle-orm';
import { z } from 'zod';

import type { AppDatabase } from '../client';
import { accounts, type Account } from '../schema';
import { newId } from '../uuid';

export const accountInputSchema = z
  .object({
    name: z.string().min(1, 'Hesap adı zorunludur').max(60),
    type: z.enum(['cash', 'bank', 'credit_card']),
    openingBalanceMinor: z.number().int().default(0),
    statementDay: z.number().int().min(1, 'Kesim günü 1-31 arasında olmalıdır').max(31).nullable().optional(),
    dueDay: z.number().int().min(1, 'Son ödeme günü 1-31 arasında olmalıdır').max(31).nullable().optional(),
    creditLimitMinor: z.number().int().positive('Kredi limiti sıfırdan büyük olmalıdır').nullable().optional(),
  })
  .superRefine((value, context) => {
    if (value.type !== 'credit_card') return;
    if (value.statementDay == null) {
      context.addIssue({ code: 'custom', message: 'Kesim günü zorunludur', path: ['statementDay'] });
    }
    if (value.dueDay == null) {
      context.addIssue({ code: 'custom', message: 'Son ödeme günü zorunludur', path: ['dueDay'] });
    }
    if (value.creditLimitMinor == null) {
      context.addIssue({ code: 'custom', message: 'Kredi limiti zorunludur', path: ['creditLimitMinor'] });
    }
  })
  .transform((value) =>
    value.type === 'credit_card'
      ? value
      : { ...value, statementDay: null, dueDay: null, creditLimitMinor: null },
  );

export type AccountInput = z.input<typeof accountInputSchema>;

export async function createAccount(db: AppDatabase, input: AccountInput): Promise<Account> {
  const values = accountInputSchema.parse(input);
  const [account] = await db
    .insert(accounts)
    .values({ id: newId(), ...values })
    .returning();
  return account;
}

export async function listAccounts(db: AppDatabase): Promise<Account[]> {
  return db
    .select()
    .from(accounts)
    .where(isNull(accounts.deletedAt))
    .orderBy(accounts.createdAt);
}

/** İşlem geçmişi olan hesap silinmez; arşivlenir ve listelerde gizlenir. */
export async function archiveAccount(db: AppDatabase, id: string): Promise<void> {
  await db
    .update(accounts)
    .set({ archived: true, updatedAt: new Date() })
    .where(and(eq(accounts.id, id), isNull(accounts.deletedAt)));
}

/** Arşivden çıkarılan hesap tekrar aktif listeye döner. */
export async function unarchiveAccount(db: AppDatabase, id: string): Promise<void> {
  await db
    .update(accounts)
    .set({ archived: false, updatedAt: new Date() })
    .where(and(eq(accounts.id, id), isNull(accounts.deletedAt)));
}

export async function softDeleteAccount(db: AppDatabase, id: string): Promise<void> {
  await db
    .update(accounts)
    .set({ deletedAt: new Date() })
    .where(and(eq(accounts.id, id), isNull(accounts.deletedAt)));
}
