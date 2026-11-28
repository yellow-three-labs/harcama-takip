/** Uygulama genelinde paylaşılan, React ve veritabanından bağımsız tipler. */

export type TransactionType = 'income' | 'expense' | 'transfer';

/** Bakiye hesabı için gereken asgari işlem alanları. */
export interface BalanceEntry {
  type: TransactionType;
  accountId: string;
  toAccountId?: string | null;
  amountMinor: number;
}

/** Raporlar için kullanılan işlem alanları. */
export interface LedgerEntry extends BalanceEntry {
  date: Date | string;
  deletedAt?: Date | string | null;
}

export interface SplitInput {
  amountMinor: number;
  categoryId?: string | null;
  note?: string | null;
}
