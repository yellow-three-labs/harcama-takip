import { isNotNull } from 'drizzle-orm';
import { useLiveQuery } from 'drizzle-orm/expo-sqlite';
import { useMemo } from 'react';

import { accounts, transactions } from '@/src/db/schema';
import { useDatabase } from '@/src/features/bootstrap/DatabaseContext';

function timestampOf(value: Date | string | null): number {
  return value == null ? 0 : new Date(value).getTime();
}

/**
 * Silinenler ekranının canlı listesi. Hesapla birlikte aynı damgada silinen
 * işlemler hesabın altında sayılır; yalnız tekil silmeler işlemler listesindedir.
 */
export function useTrashSummary() {
  const db = useDatabase();
  const { data: accountRows } = useLiveQuery(
    db.select().from(accounts).where(isNotNull(accounts.deletedAt)),
    [db],
  );
  const { data: transactionRows } = useLiveQuery(
    db.select().from(transactions).where(isNotNull(transactions.deletedAt)),
    [db],
  );

  return useMemo(() => {
    const trashedAccounts = accountRows ?? [];
    const deletedTransactions = transactionRows ?? [];
    const counts = new Map<string, number>();
    const standalone = deletedTransactions.filter((transaction) => {
      const deletedAt = timestampOf(transaction.deletedAt);
      const withAccount = trashedAccounts.some(
        (account) =>
          (transaction.accountId === account.id || transaction.toAccountId === account.id) &&
          timestampOf(account.deletedAt) === deletedAt,
      );
      if (withAccount) {
        for (const account of trashedAccounts) {
          if (
            (transaction.accountId === account.id || transaction.toAccountId === account.id) &&
            timestampOf(account.deletedAt) === deletedAt
          ) {
            counts.set(account.id, (counts.get(account.id) ?? 0) + 1);
          }
        }
      }
      return !withAccount;
    });

    return {
      accounts: trashedAccounts,
      transactions: standalone,
      counts,
      count: trashedAccounts.length + standalone.length,
    };
  }, [accountRows, transactionRows]);
}
