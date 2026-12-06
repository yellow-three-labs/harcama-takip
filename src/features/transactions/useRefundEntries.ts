import { useLiveQuery } from 'drizzle-orm/expo-sqlite';
import { useMemo } from 'react';

import {
  installmentItems,
  installmentPlans,
  transactions,
} from '@/src/db/schema';
import {
  refundedInstallmentEntries,
  type RefundedInstallmentEntry,
} from '@/src/domain/refundedInstallments';
import { useDatabase } from '@/src/features/bootstrap/DatabaseContext';

/**
 * "İade / iptal" ile silinmiş taksitli alışverişlerin ödenmiş taksitlerini
 * rapor ve bakiye girdisi olarak verir. Silinmiş satırlar da okunur; "tamamen
 * sil" edilmiş işlemler plan iade işaretsiz olduğu için burada görünmez.
 */
export function useRefundEntries(): RefundedInstallmentEntry[] {
  const db = useDatabase();
  const { data: transactionRows } = useLiveQuery(db.select().from(transactions), [db]);
  const { data: planRows } = useLiveQuery(db.select().from(installmentPlans), [db]);
  const { data: itemRows } = useLiveQuery(db.select().from(installmentItems), [db]);

  return useMemo(
    () =>
      refundedInstallmentEntries(transactionRows ?? [], planRows ?? [], itemRows ?? []),
    [transactionRows, planRows, itemRows],
  );
}
