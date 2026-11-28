import { and, eq, isNull } from 'drizzle-orm';
import { z } from 'zod';

import type { AppDatabase } from '../client';
import { accounts, type Account } from '../schema';
import { newId } from '../uuid';

export const accountInputSchema = z.object({
  name: z.string().min(1, 'Hesap adı zorunludur').max(60),
  type: z.enum(['cash', 'bank', 'credit_card']),
  openingBalanceMinor: z.number().int().default(0),
  statementDay: z.number().int().min(1).max(31).nullable().optional(),
  dueDay: z.number().int().min(1).max(31).nullable().optional(),
  creditLimitMinor: z.number().int().nonnegative().nullable().optional(),
});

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

export async function softDeleteAccount(db: AppDatabase, id: string): Promise<void> {
  await db
    .update(accounts)
    .set({ deletedAt: new Date() })
    .where(and(eq(accounts.id, id), isNull(accounts.deletedAt)));
}
