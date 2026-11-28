import * as Crypto from 'expo-crypto';
import * as SecureStore from 'expo-secure-store';
import { openDatabaseSync, type SQLiteDatabase } from 'expo-sqlite';
import { drizzle, type ExpoSQLiteDatabase } from 'drizzle-orm/expo-sqlite';

import * as schema from './schema';

const DATABASE_NAME = 'harcama-takip.db';
const KEY_ALIAS = 'harcama-takip.db.key';
const KEY_BYTES = 32;

export type AppDatabase = ExpoSQLiteDatabase<typeof schema> & { $client: SQLiteDatabase };

function toHex(bytes: Uint8Array): string {
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
}

async function getOrCreateEncryptionKey(): Promise<string> {
  let key = await SecureStore.getItemAsync(KEY_ALIAS);
  if (!key) {
    key = toHex(Crypto.getRandomBytes(KEY_BYTES));
    await SecureStore.setItemAsync(KEY_ALIAS, key);
  }
  if (!/^[0-9a-f]{64}$/.test(key)) {
    throw new Error('Veritabanı şifreleme anahtarı beklenen 32 baytlık hex değil');
  }
  return key;
}

async function openEncryptedDatabase(): Promise<SQLiteDatabase> {
  const key = await getOrCreateEncryptionKey();
  const sqlite = openDatabaseSync(DATABASE_NAME, { enableChangeListener: true });

  // SQLCipher için açılıştan sonraki İLK SQL ifadesi anahtar olmalı.
  sqlite.execSync(`PRAGMA key = "x'${key}'"`);

  // Düz SQLite PRAGMA key'i sessizce yok sayar; şifresiz veri yazılmasın.
  const cipher = sqlite.getFirstSync<{ cipher_version: string }>('PRAGMA cipher_version');
  if (cipher == null) {
    throw new Error(
      'Bu uygulama derlemesinde SQLCipher yok. expo-sqlite config plugin ile useSQLCipher açıkken yeniden derleyin.',
    );
  }

  sqlite.execSync('PRAGMA journal_mode = WAL;');
  return sqlite;
}

let sqlitePromise: Promise<SQLiteDatabase> | null = null;
let databasePromise: Promise<AppDatabase> | null = null;

/** Anahtar SecureStore'dan okunduktan sonra şifreli bağlantıyı tek kez açar. */
export function getSQLite(): Promise<SQLiteDatabase> {
  sqlitePromise ??= openEncryptedDatabase();
  return sqlitePromise;
}

export function getDatabase(): Promise<AppDatabase> {
  databasePromise ??= getSQLite().then((sqlite) => drizzle(sqlite, { schema }));
  return databasePromise;
}
