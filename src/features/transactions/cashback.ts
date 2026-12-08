/**
 * Nakit iade, gidere bağlı ayrı bir `income` işlemidir
 * (`parentTransactionId` = giderin id'si). Kullanıcı bunu listede ayrı satır
 * olarak görmek istemez; ana giderin içinde gösterilir. Bu yardımcı, iade
 * satırlarını görünür listeden ayırıp ana gider kimliğiyle eşler.
 */
export type CashbackRow = {
  id: string;
  parentTransactionId: string | null;
};

export type CashbackSplit<T extends CashbackRow> = {
  /** Ana işlemler: iade satırları çıkarılmış liste. */
  visible: T[];
  /** Ana gider id'si → bağlı iade satırı. */
  cashbackByParent: Map<string, T>;
};

export function splitCashback<T extends CashbackRow>(rows: readonly T[]): CashbackSplit<T> {
  const visible: T[] = [];
  const cashbackByParent = new Map<string, T>();

  for (const row of rows) {
    if (row.parentTransactionId) {
      cashbackByParent.set(row.parentTransactionId, row);
    } else {
      visible.push(row);
    }
  }

  return { visible, cashbackByParent };
}

export type TrashedCashbackRow = {
  id: string;
  parentTransactionId: string | null;
  deletedAt: Date | string | null;
};

export type TrashedCashbackMatch<T extends TrashedCashbackRow> = {
  /** Ana işlemler: iade satırları çıkarılmış liste. */
  visible: T[];
  /** Ana gider id'si → giderle aynı damgada silinen bağlı iade satırı. */
  cashbackByParent: Map<string, T>;
};

function timestampOf(value: Date | string | null): number {
  if (value == null) return Number.NaN;
  return new Date(value).getTime();
}

/**
 * Silinenler için iade eşlemesi. `splitCashback`'ten farkı: aynı gider için
 * birden çok silinmiş iade satırı kalmış olabilir (formdan kaldırıp tekrar
 * ekleme). Yalnız ana giderle AYNI `deletedAt` damgasını taşıyan iade eşlenir;
 * farklı damgalı (eski) iade görünmez ve eşlenmez. Böylece ekran,
 * `restoreTransaction`'ın geri getireceği kayıtla aynı kalır.
 */
export function matchTrashedCashback<T extends TrashedCashbackRow>(
  rows: readonly T[],
): TrashedCashbackMatch<T> {
  const byId = new Map<string, T>();
  for (const row of rows) {
    byId.set(row.id, row);
  }

  const visible: T[] = [];
  const cashbackByParent = new Map<string, T>();

  for (const row of rows) {
    if (!row.parentTransactionId) {
      visible.push(row);
      continue;
    }

    const parent = byId.get(row.parentTransactionId);
    if (!parent) continue;

    const rowTs = timestampOf(row.deletedAt);
    const parentTs = timestampOf(parent.deletedAt);
    if (Number.isNaN(rowTs) || Number.isNaN(parentTs) || rowTs !== parentTs) continue;

    const existing = cashbackByParent.get(row.parentTransactionId);
    if (existing && timestampOf(existing.deletedAt) === parentTs) {
      // Zaten eşleşen (aynı damgalı) aday var; sıra ne olursa olsun onu koru.
      continue;
    }

    cashbackByParent.set(row.parentTransactionId, row);
  }

  return { visible, cashbackByParent };
}
