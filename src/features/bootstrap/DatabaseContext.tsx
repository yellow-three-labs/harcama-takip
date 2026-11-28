import { createContext, useContext } from 'react';

import type { AppDatabase } from '../../db/client';

export const DatabaseContext = createContext<AppDatabase | null>(null);

export function useDatabase(): AppDatabase {
  const db = useContext(DatabaseContext);
  if (!db) {
    throw new Error('Veritabanı henüz hazır değil');
  }
  return db;
}
