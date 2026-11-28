import { useLiveQuery } from 'drizzle-orm/expo-sqlite';
import { isNull } from 'drizzle-orm';
import { useMemo } from 'react';

import { useDatabase } from '@/src/features/bootstrap/DatabaseContext';
import {
  installmentItems,
  installmentPlans,
  transactions,
  type Account,
} from '@/src/db/schema';
import {
  cardStatementSummary,
  type CardStatementSummary,
} from '@/src/domain/cardStatement';

/** Tüm kredi kartları için dönem borçları ve kullanılabilir limit. */
export function useCardStatements(
  accountRows: readonly Account[],
  today: Date = new Date(),
): Map<string, CardStatementSummary> {
  const db = useDatabase();
  const { data: transactionRows } = useLiveQuery(
    db.select().from(transactions).where(isNull(transactions.deletedAt)),
    [db],
  );
  const { data: planRows } = useLiveQuery(
    db.select().from(installmentPlans).where(isNull(installmentPlans.deletedAt)),
    [db],
  );
  const { data: itemRows } = useLiveQuery(
    db.select().from(installmentItems).where(isNull(installmentItems.deletedAt)),
    [db],
  );

  return useMemo(() => {
    const result = new Map<string, CardStatementSummary>();
    const entries = transactionRows ?? [];
    const items = itemRows ?? [];

    for (const account of accountRows) {
      if (account.type !== 'credit_card') continue;
      if (account.statementDay == null || account.creditLimitMinor == null) continue;

      const planIds = new Set(
        (planRows ?? [])
          .filter((plan) => plan.accountId === account.id)
          .map((plan) => plan.id),
      );

      result.set(
        account.id,
        cardStatementSummary({
          statementDay: account.statementDay,
          limitMinor: account.creditLimitMinor,
          today,
          expenses: entries
            .filter(
              (entry) =>
                entry.type === 'expense' &&
                entry.accountId === account.id &&
                !entry.installmentPlanId,
            )
            .map((entry) => ({ ...entry, type: 'expense' as const })),
          installmentItems: items
            .filter((item) => planIds.has(item.planId))
            .map((item) => ({
              seq: item.seq,
              amountMinor: item.amountMinor,
              interestMinor: item.interestMinor,
              statementDate: item.statementDate,
            })),
          payments: entries
            .filter((entry) => entry.type === 'transfer' && entry.toAccountId === account.id)
            .map((entry) => ({ date: entry.date, amountMinor: entry.amountMinor })),
        }),
      );
    }
    return result;
  }, [accountRows, transactionRows, planRows, itemRows, today]);
}
