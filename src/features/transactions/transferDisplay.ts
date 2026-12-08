import type { TransactionType } from '@/src/domain/types';

export type TransferDisplayRow = {
  type: TransactionType;
  accountId: string;
  toAccountId: string | null;
};

export type TransferDisplay = {
  /** Hesap filtresi seçiliyken yönü gösterir; "Tüm hesaplar"da belirsizdir. */
  prefix: '+' | '−' | undefined;
};

/**
 * Transfer satırının tutar önekini hesaplar. Yalnız transfer için anlamlıdır;
 * filtre hesabı kaynaksa para çıkar (−), hedefse girer (+).
 */
export function transferDisplay(
  transaction: TransferDisplayRow,
  accountFilter: string | null,
): TransferDisplay {
  if (transaction.type !== 'transfer' || !accountFilter) {
    return { prefix: undefined };
  }
  if (transaction.accountId === accountFilter) {
    return { prefix: '−' };
  }
  if (transaction.toAccountId === accountFilter) {
    return { prefix: '+' };
  }
  return { prefix: undefined };
}

export function transferDisplayPrefix(
  transaction: TransferDisplayRow,
  accountFilter: string | null,
): '+' | '−' | undefined {
  return transferDisplay(transaction, accountFilter).prefix;
}
