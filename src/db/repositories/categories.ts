import { and, eq, isNull, or } from 'drizzle-orm';
import { z } from 'zod';

import type { AppDatabase } from '../client';
import { categories, type Category } from '../schema';
import { newId } from '../uuid';

export const categoryInputSchema = z.object({
  name: z.string().trim().min(1, 'Kategori adı zorunludur').max(40),
  kind: z.enum(['income', 'expense']),
  parentId: z.string().nullable().optional(),
  icon: z.string().nullable().optional(),
  color: z.string().nullable().optional(),
});

export type CategoryInput = z.input<typeof categoryInputSchema>;

/**
 * Türkçe büyük/küçük harf duyarsız karşılaştırma için yardımcı.
 * SQLite'da LOWER/TR UPPER güvenilir değil; uygulama seviyesinde kontrol ederiz.
 * Node.js test ortamında locale desteklenmeyebilir, bu yüzden manuel mapping kullanıyoruz.
 * Karşılaştırma amaçlı: I ve İ her ikisi de 'i' olmalı (case-insensitive).
 */
function toTurkishLower(value: string): string {
  // Türkçe harf dönüşümleri (büyük -> küçük, case-insensitive karşılaştırma için)
  // I ve İ her ikisi de 'i' olur
  const turkishMap: Record<string, string> = {
    'İ': 'i',
    'I': 'i',  // Case-insensitive karşılaştırma için I de 'i' olur
    'Ğ': 'ğ',
    'Ü': 'ü',
    'Ş': 'ş',
    'Ö': 'ö',
    'Ç': 'ç',
  };
  
  return value
    .split('')
    .map(char => turkishMap[char] ?? char.toLowerCase())
    .join('');
}

/**
 * Aynı türde (kind) silinmemiş ve aynı ada sahip (Türkçe case-insensitive) kategori var mı?
 * Kendi ID'si hariç (güncelleme için).
 */
async function checkDuplicateName(
  db: AppDatabase,
  name: string,
  kind: Category['kind'],
  excludeId?: string,
): Promise<boolean> {
  const all = await db
    .select({ id: categories.id, name: categories.name })
    .from(categories)
    .where(and(eq(categories.kind, kind), isNull(categories.deletedAt)));

  const lowerName = toTurkishLower(name);
  return all.some(
    (c) => c.id !== excludeId && toTurkishLower(c.name) === lowerName,
  );
}

/**
 * parentId geçerli mi kontrol eder:
 * - aynı kind'da olmalı
 * - silinmemiş olmalı
 * - parentId null olmalı (ana kategori olmalı, yani alt kategori değil)
 */
async function validateParent(
  db: AppDatabase,
  parentId: string,
  kind: Category['kind'],
): Promise<Category> {
  const [parent] = await db
    .select()
    .from(categories)
    .where(and(eq(categories.id, parentId), isNull(categories.deletedAt)));

  if (!parent) {
    throw new Error('Ebeveyn kategori bulunamadı veya silinmiş');
  }
  if (parent.kind !== kind) {
    throw new Error('Ebeveyn kategori aynı türde olmalı');
  }
  if (parent.parentId != null) {
    throw new Error('Ebeveyn kategori ana kategori olmalı (alt kategori olamaz)');
  }
  return parent;
}

export async function createCategory(db: AppDatabase, input: CategoryInput): Promise<Category> {
  const values = categoryInputSchema.parse(input);

  // Aynı ada sahip kategori var mı kontrol et
  if (await checkDuplicateName(db, values.name, values.kind)) {
    throw new Error('Bu adda bir kategori zaten var');
  }

  // parentId varsa doğrula
  if (values.parentId) {
    await validateParent(db, values.parentId, values.kind);
  }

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

export async function updateCategory(
  db: AppDatabase,
  id: string,
  input: Partial<CategoryInput>,
): Promise<Category> {
  const values = categoryInputSchema.partial().parse(input);

  // Mevcut kategori
  const [existing] = await db
    .select()
    .from(categories)
    .where(and(eq(categories.id, id), isNull(categories.deletedAt)));

  if (!existing) {
    throw new Error('Kategori bulunamadı');
  }

  // kind değiştirilemez
  if (values.kind != null && values.kind !== existing.kind) {
    throw new Error('Kategori türü değiştirilemez');
  }

  const kind = existing.kind;

  // name değişiyorsa duplicate kontrol
  if (values.name != null && values.name !== existing.name) {
    if (await checkDuplicateName(db, values.name, kind, id)) {
      throw new Error('Bu adda bir kategori zaten var');
    }
  }

  // parentId değişiyorsa doğrula
  if (values.parentId !== undefined) {
    if (values.parentId != null) {
      // Kendi kendine parent olamaz
      if (values.parentId === id) {
        throw new Error('Kategori kendi ebeveyni olamaz');
      }
      // parentId null olmalı (ana kategori)
      await validateParent(db, values.parentId, kind);
    }
    // null ise parentId kaldırılıyor, bu geçerli

    // Eğer kategori silinmemiş alt kategorilere sahipse, başka bir kategorinin altına alınamaz
    if (values.parentId != null) {
      const children = await db
        .select({ id: categories.id })
        .from(categories)
        .where(and(eq(categories.parentId, id), isNull(categories.deletedAt)));

      if (children.length > 0) {
        throw new Error('Alt kategorisi olan bir kategori başka bir kategorinin altına alınamaz');
      }
    }
  }

  const updateData = {
    ...values,
    updatedAt: new Date(),
  };

  const [updated] = await db
    .update(categories)
    .set(updateData)
    .where(eq(categories.id, id))
    .returning();

  return updated;
}

export async function softDeleteCategory(db: AppDatabase, id: string): Promise<void> {
  const now = new Date();

  // Önce kategoriyi bul
  const [category] = await db
    .select()
    .from(categories)
    .where(and(eq(categories.id, id), isNull(categories.deletedAt)));

  if (!category) {
    return; // zaten silinmiş veya yok
  }

  // Alt kategorileri bul ve hepsini aynı deletedAt ile sil
  const subcategories = await db
    .select({ id: categories.id })
    .from(categories)
    .where(and(eq(categories.parentId, id), isNull(categories.deletedAt)));

  const allIds = [id, ...subcategories.map((c) => c.id)];

  await db
    .update(categories)
    .set({ deletedAt: now, updatedAt: now })
    .where(or(...allIds.map((catId) => eq(categories.id, catId))));
}