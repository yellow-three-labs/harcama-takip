import { createTestDatabase, rowCount } from '../testing/inMemoryDb';
import { seedDefaultAccount } from '../../seed';

describe('seedDefaultAccount', () => {
  it('boş DB\'de 1 "Nakit" hesabı oluşur', async () => {
    const { db, sqlite } = createTestDatabase();
    await seedDefaultAccount(db);

    expect(rowCount(sqlite, 'accounts')).toBe(1);
    const row = sqlite.prepare('SELECT name, type, opening_balance_minor, deleted_at, archived FROM accounts').get() as {
      name: string;
      type: string;
      opening_balance_minor: number;
      deleted_at: number | null;
      archived: number;
    };
    expect(row).toMatchObject({
      name: 'Nakit',
      type: 'cash',
      opening_balance_minor: 0,
      deleted_at: null,
      archived: 0,
    });
  });

  it('iki kez çağırınca hâlâ 1', async () => {
    const { db, sqlite } = createTestDatabase();
    await seedDefaultAccount(db);
    await seedDefaultAccount(db);
    expect(rowCount(sqlite, 'accounts')).toBe(1);
  });

  it('yalnız yumuşak silinmiş bir hesap varken çağırınca yeni hesap OLUŞMAZ', async () => {
    const { db, sqlite } = createTestDatabase();
    sqlite
      .prepare(
        "INSERT INTO accounts (id, name, type, currency, opening_balance_minor, archived, created_at, updated_at, deleted_at) VALUES ('a1','Eski','cash','TRY',0,0,0,0,1000)",
      )
      .run();

    await seedDefaultAccount(db);
    expect(rowCount(sqlite, 'accounts')).toBe(1);
  });
});
