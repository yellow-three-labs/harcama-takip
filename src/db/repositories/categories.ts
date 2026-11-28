import { and, eq, isNull } from 'drizzle-orm';
import { z } from 'zod';

import type { AppDatabase } from '../client';
import { categories, type Category } from '../schema';
import { newId } from '../uuid';

export const categoryInputSchema = z.object({
  name: z.string().min(1, 'Kategori adı zorunludur').max(40),
  kind: z.enum(['income', 'expense']),
  parentId: z.string().nullable().optional(),
  icon: z.string().nullable().optional(),
  color: z.string().nullable().optional(),
});

export type CategoryInput = z.input<typeof categoryInputSchema>;

export async function createCategory(db: AppDatabase, input: CategoryInput): Promise<Category> {
  const values = categoryInputSchema.parse(input);
  const [category] = await db
    .insert(categories)
    .values({ id: newId(), ...values })
    .returning();
  return category;
}

export async function listCategories(
  db: AppDatabase,
  kind?: Category['kind'],
): Promise<Category[]> {
  return db
    .select()
    .from(categories)
    .where(
      kind
        ? and(isNull(categories.deletedAt), eq(categories.kind, kind))
        : isNull(categories.deletedAt),
    )
    .orderBy(categories.name);
}

export async function softDeleteCategory(db: AppDatabase, id: string): Promise<void> {
  await db
    .update(categories)
    .set({ deletedAt: new Date() })
    .where(and(eq(categories.id, id), isNull(categories.deletedAt)));
}
