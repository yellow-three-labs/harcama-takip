import { assertMinor, sumMinor } from './money';
import type { BalanceEntry } from './types';

/** Bakiye kolonu tutulmaz; açılış bakiyesi + işlemlerden türetilir. */
export function computeBalance(
  openingMinor: number,
  transactions: readonly BalanceEntry[],
  accountId: string,
): number {
  assertMinor(openingMinor, 'Açılış bakiyesi');
  let delta = 0;

  for (const transaction of transactions) {
    assertMinor(transaction.amountMinor, 'İşlem tutarı');
    const isSource = transaction.accountId === accountId;
    const isTarget = transaction.toAccountId === accountId;

    switch (transaction.type) {
      case 'income':
        if (isSource) delta += transaction.amountMinor;
        break;
      case 'expense':
        if (isSource) delta -= transaction.amountMinor;
        break;
      case 'transfer':
        if (isSource) delta -= transaction.amountMinor;
        if (isTarget) delta += transaction.amountMinor;
        break;
      default:
        throw new TypeError(`Bilinmeyen işlem türü: ${String(transaction.type)}`);
    }
  }

  return sumMinor([openingMinor, delta]);
}

/** Limit aşımı negatif değerle görünür; sıfıra kırpılmaz. */
export function computeAvailableCredit(limitMinor: number, unpaidMinor: number): number {
  assertMinor(limitMinor, 'Kredi limiti');
  assertMinor(unpaidMinor, 'Ödenmemiş borç');
  return sumMinor([limitMinor, -unpaidMinor]);
}
