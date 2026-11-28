import type { Transaction } from '@/src/db/schema';
import type { DebtMoveKind } from '@/src/domain/debts';

export type TransactionTitleRow = Pick<
  Transaction,
  'id' | 'type' | 'accountId' | 'toAccountId' | 'categoryId'
> & {
  debtKind?: DebtMoveKind | null;
};

type SplitCategorySource = {
  transactionId: string;
  categoryId: string | null;
  deletedAt?: Date | string | null;
};

/** Kategorisiz bölünmüş işlemlerde alt kalem kategorileri başlık olur. */
function splitCategoryTitle(names: readonly string[]): string {
  if (names.length === 0) return 'Kategorisiz';
  if (names.length === 1) return names[0];
  if (names.length === 2) return `${names[0]} + ${names[1]}`;
  return `${names[0]} + ${names.length - 1} kategori`;
}

/** İşlem listesi ve Silinenler aynı kategori eşlemesini kullanır. */
export function buildSplitCategoryNames(
  splits: readonly SplitCategorySource[],
  categoryNames: ReadonlyMap<string, string>,
): Map<string, string[]> {
  const byTransaction = new Map<string, string[]>();
  for (const split of splits) {
    if (split.deletedAt) continue;
    const name = split.categoryId
      ? (categoryNames.get(split.categoryId) ?? 'Kategorisiz')
      : 'Kategorisiz';
    const names = byTransaction.get(split.transactionId) ?? [];
    if (!names.includes(name)) names.push(name);
    byTransaction.set(split.transactionId, names);
  }
  return byTransaction;
}

const DEBT_TITLE: Readonly<Record<DebtMoveKind, (name: string) => string>> = {
  lend: (name) => `${name}'e borç verildi`,
  payment_made: (name) => `${name}'e ödeme yapıldı`,
  borrow: (name) => `${name}'ten borç alındı`,
  payment_received: (name) => `${name}'ten ödeme alındı`,
};

/**
 * İşlemler, Silinenler ve borç geçmişindeki satır başlığının tek kaynağı.
 * Kişi hesabına yazılmış borç hareketleri "Ahmet'e borç verildi" gibi okunur.
 */
export function transactionTitle(
  transaction: TransactionTitleRow,
  accountNames: ReadonlyMap<string, string>,
  categoryNames: ReadonlyMap<string, string>,
  splitCategories: ReadonlyMap<string, readonly string[]>,
  personIds: ReadonlySet<string> = new Set(),
): string {
  if (transaction.type === 'transfer') {
    const source = accountNames.get(transaction.accountId) ?? 'Bilinmeyen hesap';
    const target = transaction.toAccountId
      ? (accountNames.get(transaction.toAccountId) ?? '?')
      : '?';
    const person =
      transaction.toAccountId && personIds.has(transaction.toAccountId)
        ? target
        : personIds.has(transaction.accountId)
          ? source
          : null;
    if (person && transaction.debtKind) {
      return DEBT_TITLE[transaction.debtKind](person);
    }
    return `${source} → ${target}`;
  }
  if (transaction.categoryId) {
    return categoryNames.get(transaction.categoryId) ?? 'Kategorisiz';
  }
  return splitCategoryTitle(splitCategories.get(transaction.id) ?? []);
}
