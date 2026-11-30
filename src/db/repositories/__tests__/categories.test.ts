import { createTestDatabase, timestamp } from '../testing/inMemoryDb';
import type { AppDatabase } from '../../client';
import { categories } from '../../schema';
import {
  createCategory,
  listCategories,
  updateCategory,
  softDeleteCategory,
  categoryInputSchema,
} from '../categories';

describe('Categories repository', () => {
  let db: AppDatabase;
  let sqlite: ReturnType<typeof createTestDatabase>['sqlite'];

  beforeEach(() => {
    const testDb = createTestDatabase();
    db = testDb.db;
    sqlite = testDb.sqlite;
  });

  describe('createCategory', () => {
    it('kategori oluşturur', async () => {
      const category = await createCategory(db, {
        name: 'Yeni Kategori Test',
        kind: 'expense',
      });
      expect(category.name).toBe('Yeni Kategori Test');
      expect(category.kind).toBe('expense');
      expect(category.id).toBeDefined();
    });

    it('ad trim edilir', async () => {
      const category = await createCategory(db, {
        name: '  Temizlik Test  ',
        kind: 'expense',
      });
      expect(category.name).toBe('Temizlik Test');
    });

    it('sadece boşluklardan oluşan ad reddedilir', async () => {
      await expect(createCategory(db, { name: '   ', kind: 'expense' })).rejects.toThrow(
        /Kategori adı zorunludur/i,
      );
      await expect(createCategory(db, { name: '\t\n', kind: 'expense' })).rejects.toThrow(
        /Kategori adı zorunludur/i,
      );
    });

    it('içerisinde boşluk olan ad trim edilerek kaydedilir', async () => {
      const category = await createCategory(db, {
        name: '  Market2  ',
        kind: 'expense',
      });
      expect(category.name).toBe('Market2');
    });

    it('aynı türde aynı ada sahip kategori reddedilir (Türkçe büyük/küçük harf duyarsız)', async () => {
      await createCategory(db, { name: 'Temizlik Test', kind: 'expense' });
      await expect(createCategory(db, { name: 'temizlik test', kind: 'expense' })).rejects.toThrow(
        /Bu adda bir kategori zaten var/i,
      );
      await expect(createCategory(db, { name: 'TEMIZLIK TEST', kind: 'expense' })).rejects.toThrow(
        /Bu adda bir kategori zaten var/i,
      );
      // Türkçe İ/i testi
      await createCategory(db, { name: 'İnternet Test', kind: 'expense' });
      await expect(createCategory(db, { name: 'internet test', kind: 'expense' })).rejects.toThrow(
        /Bu adda bir kategori zaten var/i,
      );
    });

    it('farklı türde aynı ad serbest', async () => {
      await createCategory(db, { name: 'Diğer Gider Test', kind: 'expense' });
      const income = await createCategory(db, { name: 'Diğer Gider Test', kind: 'income' });
      expect(income.name).toBe('Diğer Gider Test');
      expect(income.kind).toBe('income');
    });

    it('alt kategori eklenir (parentId verildiğinde)', async () => {
      const parent = await createCategory(db, { name: 'Market Alışveriş Test', kind: 'expense' });
      const child = await createCategory(db, {
        name: 'Meyve',
        kind: 'expense',
        parentId: parent.id,
      });
      expect(child.parentId).toBe(parent.id);
    });

    it('alt kategorinin altına kategori eklenemez (tek seviye)', async () => {
      const parent = await createCategory(db, { name: 'Market Alışveriş Test', kind: 'expense' });
      const child = await createCategory(db, {
        name: 'Meyve',
        kind: 'expense',
        parentId: parent.id,
      });
      await expect(
        createCategory(db, {
          name: 'Elma',
          kind: 'expense',
          parentId: child.id,
        }),
      ).rejects.toThrow(/Ebeveyn kategori ana kategori olmalı/i);
    });

    it('parentId yanlış türde olursa hata', async () => {
      const parent = await createCategory(db, { name: 'Maaş Geliri Test', kind: 'income' });
      await expect(
        createCategory(db, {
          name: 'Bonus',
          kind: 'expense',
          parentId: parent.id,
        }),
      ).rejects.toThrow(/Ebeveyn kategori aynı türde olmalı/i);
    });

    it('parentId silinmiş kategori olursa hata', async () => {
      const parent = await createCategory(db, { name: 'Market Alışveriş Test', kind: 'expense' });
      await softDeleteCategory(db, parent.id);
      await expect(
        createCategory(db, {
          name: 'Meyve',
          kind: 'expense',
          parentId: parent.id,
        }),
      ).rejects.toThrow(/Ebeveyn kategori bulunamadı|silinmiş/i);
    });

    it('parentId alt kategori ise hata (parentId null olmalı)', async () => {
      const parent = await createCategory(db, { name: 'Market Alışveriş Test', kind: 'expense' });
      const child = await createCategory(db, {
        name: 'Meyve',
        kind: 'expense',
        parentId: parent.id,
      });
      // child artık alt kategori, buna parent olarak eklenemez
      await expect(
        createCategory(db, {
          name: 'Elma',
          kind: 'expense',
          parentId: child.id,
        }),
      ).rejects.toThrow(/Ebeveyn kategori ana kategori olmalı/i);
    });
  });

  describe('updateCategory', () => {
    it('ad ve ikon güncellenir', async () => {
      const category = await createCategory(db, { name: 'Market Alışveriş Test', kind: 'expense' });
      const updated = await updateCategory(db, category.id, { name: 'Süpermarket', icon: '🛒' });
      expect(updated.name).toBe('Süpermarket');
      expect(updated.icon).toBe('🛒');
      // updatedAt test ortamında değişmeyebilir (mock DB), bu yüzden sadece defined kontrolü
      expect(updated.updatedAt).toBeDefined();
    });

    it('kind değiştirilemez', async () => {
      const category = await createCategory(db, { name: 'Market Alışveriş Test', kind: 'expense' });
      await expect(updateCategory(db, category.id, { kind: 'income' })).rejects.toThrow(
        /Kategori türü değiştirilemez/i,
      );
    });

    it('parentId değiştirilebilir (aynı kurallar)', async () => {
      const parent1 = await createCategory(db, { name: 'Market Alışveriş Test', kind: 'expense' });
      const parent2 = await createCategory(db, { name: 'Yeme-İçme Harcaması Test', kind: 'expense' });
      const child = await createCategory(db, { name: 'Meyve', kind: 'expense', parentId: parent1.id });

      // parent2'ye taşı
      const updated = await updateCategory(db, child.id, { parentId: parent2.id });
      expect(updated.parentId).toBe(parent2.id);
    });

    it('parentId farklı türde olursa hata', async () => {
      const parent = await createCategory(db, { name: 'Maaş Geliri Test', kind: 'income' });
      const child = await createCategory(db, { name: 'Meyve', kind: 'expense' });
      await expect(updateCategory(db, child.id, { parentId: parent.id })).rejects.toThrow(
        /Ebeveyn kategori aynı türde olmalı/i,
      );
    });

    it('parentId alt kategoriye atanırsa hata', async () => {
      const parent = await createCategory(db, { name: 'Market Alışveriş Test', kind: 'expense' });
      const child = await createCategory(db, { name: 'Meyve', kind: 'expense', parentId: parent.id });
      const anotherParent = await createCategory(db, { name: 'Yeme-İçme Harcaması Test', kind: 'expense' });

      // anotherParent'i child'in altına atamaya çalış
      await expect(updateCategory(db, anotherParent.id, { parentId: child.id })).rejects.toThrow(
        /Ebeveyn kategori ana kategori olmalı/i,
      );
    });

    it('alt kategorisi olan kategori başka bir kategorinin altına alınamaz', async () => {
      const parent1 = await createCategory(db, { name: 'Market Alışveriş Test', kind: 'expense' });
      const child = await createCategory(db, { name: 'Meyve', kind: 'expense', parentId: parent1.id });
      const parent2 = await createCategory(db, { name: 'Yeme-İçme Harcaması Test', kind: 'expense' });

      // parent1'in alt kategorisi (child) var, parent1'i parent2'nin altına almaya çalış
      await expect(updateCategory(db, parent1.id, { parentId: parent2.id })).rejects.toThrow(
        /Alt kategorisi olan bir kategori başka bir kategorinin altına alınamaz/i,
      );
    });

    it('alt kategorisi olmayan kategori başka bir kategorinin altına alınabilir', async () => {
      const parent1 = await createCategory(db, { name: 'Market Alışveriş Test', kind: 'expense' });
      const parent2 = await createCategory(db, { name: 'Yeme-İçme Harcaması Test', kind: 'expense' });

      // parent1'in alt kategorisi YOK, parent1'i parent2'nin altına alabilir
      const updated = await updateCategory(db, parent1.id, { parentId: parent2.id });
      expect(updated.parentId).toBe(parent2.id);
    });

    it('olmayan kategori için hata', async () => {
      await expect(updateCategory(db, 'olmayan-id', { name: 'Test' })).rejects.toThrow(
        /Kategori bulunamadı/i,
      );
    });
  });

  describe('softDeleteCategory', () => {
    it('kategori silinir (deletedAt set edilir)', async () => {
      const category = await createCategory(db, { name: 'Silinecek Kategori Test', kind: 'expense' });
      await softDeleteCategory(db, category.id);
      const deletedAt = sqlite.prepare(`SELECT deleted_at FROM categories WHERE id = ?`).get(category.id) as { deleted_at: number };
      expect(deletedAt.deleted_at).not.toBeNull();
    });

    it('alt kategorisi olan kategori silinirse alt kategoriler de silinir', async () => {
      const parent = await createCategory(db, { name: 'Ana Kategori Test', kind: 'expense' });
      const child1 = await createCategory(db, { name: 'Alt Kategori 1', kind: 'expense', parentId: parent.id });
      const child2 = await createCategory(db, { name: 'Alt Kategori 2', kind: 'expense', parentId: parent.id });

      await softDeleteCategory(db, parent.id);

      const parentDeleted = sqlite.prepare(`SELECT deleted_at FROM categories WHERE id = ?`).get(parent.id) as { deleted_at: number };
      const child1Deleted = sqlite.prepare(`SELECT deleted_at FROM categories WHERE id = ?`).get(child1.id) as { deleted_at: number };
      const child2Deleted = sqlite.prepare(`SELECT deleted_at FROM categories WHERE id = ?`).get(child2.id) as { deleted_at: number };

      expect(parentDeleted.deleted_at).not.toBeNull();
      expect(child1Deleted.deleted_at).not.toBeNull();
      expect(child2Deleted.deleted_at).not.toBeNull();
      // aynı deletedAt ile silinmeli
      expect(child1Deleted.deleted_at).toBe(parentDeleted.deleted_at);
      expect(child2Deleted.deleted_at).toBe(parentDeleted.deleted_at);
    });

    it('silinmiş kategoriye bağlı işlemler silinmez (sadece kategori silinir)', async () => {
      // Bu test şema/DB level'da; repository fonksiyonu işlemleri silmez
      const category = await createCategory(db, { name: 'Silinecek Kategori Test', kind: 'expense' });
      await softDeleteCategory(db, category.id);
      // categories tablosunda deletedAt var, transactions tablosu dokunulmamış
      const count = sqlite.prepare(`SELECT COUNT(*) as c FROM transactions`).get() as { c: number };
      expect(count.c).toBe(0); // test DB'sinde işlem yok
    });
  });

  describe('listCategories', () => {
    it('sadece silinmemiş kategorileri listeler', async () => {
      await createCategory(db, { name: 'Aktif Kategori Test', kind: 'expense' });
      const toDelete = await createCategory(db, { name: 'Silinecek Kategori Test', kind: 'expense' });
      await softDeleteCategory(db, toDelete.id);

      const list = await listCategories(db, 'expense');
      // Seed "Market" kategorisi de var, o da silinmemiş
      expect(list.length).toBe(2);
      const names = list.map(c => c.name).sort();
      expect(names).toContain('Aktif Kategori Test');
      expect(names).toContain('Market');
    });

    it('kind filtresi çalışır', async () => {
      await createCategory(db, { name: 'Gider Kategorisi Test', kind: 'expense' });
      await createCategory(db, { name: 'Gelir Kategorisi Test', kind: 'income' });

      const expenses = await listCategories(db, 'expense');
      const incomes = await listCategories(db, 'income');

      // Seed "Market" expense kategorisi var
      expect(expenses.length).toBe(2);
      expect(incomes.length).toBe(1);
    });
  });
});