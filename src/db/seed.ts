import type { AppDatabase } from './client';
import { newId } from './uuid';
import { accounts, categories } from './schema';
import { createAccount } from './repositories/accounts';

export const DEFAULT_CATEGORIES = [
  { name: 'Market', kind: 'expense', icon: '🛒' },
  { name: 'Yeme-İçme', kind: 'expense', icon: '🍽️' },
  { name: 'Ulaşım', kind: 'expense', icon: '🚌' },
  { name: 'Faturalar', kind: 'expense', icon: '🧾' },
  { name: 'Kira', kind: 'expense', icon: '🏠' },
  { name: 'Sağlık', kind: 'expense', icon: '💊' },
  { name: 'Giyim', kind: 'expense', icon: '👕' },
  { name: 'Eğlence', kind: 'expense', icon: '🎬' },
  { name: 'Eğitim', kind: 'expense', icon: '📚' },
  { name: 'Diğer', kind: 'expense', icon: '📦' },
  { name: 'Maaş', kind: 'income', icon: '💼' },
  { name: 'Ek Gelir', kind: 'income', icon: '💡' },
  { name: 'Nakit iade', kind: 'income', icon: '💸' },
  { name: 'Diğer', kind: 'income', icon: '📦' },
] as const;

/** Kategori tablosu boşsa varsayılan Türkçe seti bir kez yazar. */
export async function seedCategories(db: AppDatabase): Promise<void> {
  const existing = await db
    .select({ id: categories.id })
    .from(categories)
    .limit(1);

  if (existing.length > 0) return;

  await db.insert(categories).values(
    DEFAULT_CATEGORIES.map((category) => ({
      id: newId(),
      name: category.name,
      kind: category.kind,
      icon: category.icon,
    })),
  );
}

/**
 * Gerçekten ilk kurulumda varsayılan nakit hesabı oluşturur. Herhangi bir hesap
 * satırı (silinmiş/arşivli/kişi dahil) varsa hiçbir şey yapmaz.
 */
export async function seedDefaultAccount(db: AppDatabase): Promise<void> {
  const existing = await db.select({ id: accounts.id }).from(accounts).limit(1);
  if (existing.length > 0) return;

  await createAccount(db, { name: 'Nakit', type: 'cash', openingBalanceMinor: 0 });
}
