import { DatabaseSync, type SQLInputValue } from 'node:sqlite';

import { drizzle } from 'drizzle-orm/sqlite-proxy';

import type { AppDatabase } from '../../client';
import * as schema from '../../schema';

// jest-expo expo-crypto yerine boş bir modül verir; test kimlikleri yerel üretilir.
jest.mock('expo-crypto', () => {
  let counter = 0;
  return { randomUUID: () => `test-id-${++counter}` };
});

/**
 * Gerçek SQLite davranışıyla repository testi yapmak için bellek içi veritabanı.
 * node:sqlite yalnızca test ortamında kullanılır; uygulama expo-sqlite kullanır.
 */
const DDL = `
CREATE TABLE accounts (
  id text PRIMARY KEY NOT NULL, name text NOT NULL, type text NOT NULL,
  currency text DEFAULT 'TRY' NOT NULL, opening_balance_minor integer DEFAULT 0 NOT NULL,
  opening_date integer, note text, statement_day integer, due_day integer, credit_limit_minor integer,
  archived integer DEFAULT false NOT NULL,
  created_at integer NOT NULL, updated_at integer NOT NULL, deleted_at integer
);
CREATE TABLE categories (
  id text PRIMARY KEY NOT NULL, name text NOT NULL, kind text NOT NULL, parent_id text,
  icon text, color text, currency text DEFAULT 'TRY' NOT NULL,
  created_at integer NOT NULL, updated_at integer NOT NULL, deleted_at integer
);
CREATE TABLE recurring_rules (
  id text PRIMARY KEY NOT NULL, name text NOT NULL, type text NOT NULL,
  account_id text NOT NULL, to_account_id text, category_id text,
  amount_minor integer, note text,
  frequency text, day_of_month integer, weekday integer, month_of_year integer,
  next_due_date integer, end_date integer, paused integer DEFAULT 0 NOT NULL,
  currency text DEFAULT 'TRY' NOT NULL,
  created_at integer NOT NULL, updated_at integer NOT NULL, deleted_at integer,
  FOREIGN KEY (account_id) REFERENCES accounts(id), FOREIGN KEY (category_id) REFERENCES categories(id)
);
CREATE TABLE transactions (
  id text PRIMARY KEY NOT NULL, type text NOT NULL, account_id text NOT NULL, to_account_id text,
  amount_minor integer NOT NULL, category_id text, date integer NOT NULL, note text,
  installment_plan_id text, parent_transaction_id text, recurring_rule_id text,
  currency text DEFAULT 'TRY' NOT NULL, debt_kind text,
  created_at integer NOT NULL, updated_at integer NOT NULL, deleted_at integer,
  FOREIGN KEY (account_id) REFERENCES accounts(id), FOREIGN KEY (category_id) REFERENCES categories(id),
  FOREIGN KEY (recurring_rule_id) REFERENCES recurring_rules(id)
);
CREATE TABLE transaction_splits (
  id text PRIMARY KEY NOT NULL, transaction_id text NOT NULL, category_id text,
  amount_minor integer NOT NULL, note text, currency text DEFAULT 'TRY' NOT NULL,
  created_at integer NOT NULL, updated_at integer NOT NULL, deleted_at integer,
  FOREIGN KEY (transaction_id) REFERENCES transactions(id)
);
CREATE TABLE installment_plans (
  id text PRIMARY KEY NOT NULL, account_id text NOT NULL, total_minor integer NOT NULL,
  count integer NOT NULL, interest_minor integer DEFAULT 0 NOT NULL, first_statement_date integer NOT NULL,
  cancelled_at integer,
  currency text DEFAULT 'TRY' NOT NULL,
  created_at integer NOT NULL, updated_at integer NOT NULL, deleted_at integer,
  FOREIGN KEY (account_id) REFERENCES accounts(id)
);
CREATE TABLE installment_items (
  id text PRIMARY KEY NOT NULL, plan_id text NOT NULL, seq integer NOT NULL,
  amount_minor integer NOT NULL, interest_minor integer DEFAULT 0 NOT NULL, statement_date integer NOT NULL,
  currency text DEFAULT 'TRY' NOT NULL,
  created_at integer NOT NULL, updated_at integer NOT NULL, deleted_at integer,
  FOREIGN KEY (plan_id) REFERENCES installment_plans(id)
);
INSERT INTO categories (id, name, kind, currency, created_at, updated_at)
VALUES ('market', 'Market', 'expense', 'TRY', 0, 0);
`;

export interface TestDatabase {
  db: AppDatabase;
  sqlite: DatabaseSync;
}

export function createTestDatabase(): TestDatabase {
  const sqlite = new DatabaseSync(':memory:');
  sqlite.exec(DDL);

  const db = drizzle(
    async (query, params, method) => {
      const statement = sqlite.prepare(query);
      // Drizzle eşleştiricisi satırları kolon sırasına göre dizi olarak bekler.
      statement.setReturnArrays(true);
      const values = params as SQLInputValue[];
      if (method === 'run') {
        statement.run(...values);
        return { rows: [] };
      }
      if (method === 'get') {
        // sqlite-proxy tipi dizi bekler; çalışma zamanında tek satır nesnesi gerekir.
        return { rows: statement.get(...values) ?? null } as never;
      }
      return { rows: statement.all(...values) };
    },
    { schema },
  );

  const client = {
    getFirstSync<T>(query: string, ...params: SQLInputValue[]): T | undefined {
      return sqlite.prepare(query).get(...params) as T | undefined;
    },
    async withTransactionAsync(callback: () => Promise<void>): Promise<void> {
      await db.transaction(async () => {
        await callback();
      });
    },
  };

  return { db: Object.assign(db, { $client: client }) as unknown as AppDatabase, sqlite };
}

export function rowCount(sqlite: DatabaseSync, table: string): number {
  return (sqlite.prepare(`SELECT COUNT(*) AS count FROM ${table}`).get() as { count: number }).count;
}

/** Ham deleted_at değeri (saniye); Drizzle timestamp modu saniye saklar. */
export function rawDeletedAt(sqlite: DatabaseSync, table: string, id: string): number | null {
  const row = sqlite.prepare(`SELECT deleted_at FROM ${table} WHERE id = ?`).get(id) as
    | { deleted_at: number | null }
    | undefined;
  return row?.deleted_at ?? null;
}

export function rawIds(sqlite: DatabaseSync, table: string, where = ''): string[] {
  const rows = sqlite.prepare(`SELECT id FROM ${table}${where ? ` WHERE ${where}` : ''}`).all() as Array<{
    id: string;
  }>;
  return rows.map((row) => row.id);
}

export function timestamp(date: Date): number {
  return Math.floor(date.getTime() / 1000);
}
