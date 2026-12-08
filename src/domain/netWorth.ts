import { computeBalance } from './balance';
import type { BalanceEntry } from './types';

export interface NetWorthAccount {
  id: string;
  type: 'cash' | 'bank' | 'credit_card' | 'person';
  openingBalanceMinor: number;
}

export interface NetWorth {
  assetsMinor: number;
  cardDebtMinor: number;
  receivableMinor: number;
  payableMinor: number;
  netMinor: number;
}

/**
 * Aktif para hesaplarının net durumunu hesaplar. Kişi hesapları yok sayılır.
 * Kredi kartı bakiyesi negatifse borç (pozitif sayı), pozitifse varlığa eklenir.
 * Alacak/borç (kişiler) debts ile eklenir; hesap döngüsünde kişi çift sayılmaz.
 */
export function computeNetWorth(
  accounts: readonly NetWorthAccount[],
  entries: readonly BalanceEntry[],
  debts?: { receivableMinor: number; payableMinor: number },
): NetWorth {
  let assetsMinor = 0;
  let cardDebtMinor = 0;

  for (const account of accounts) {
    if (account.type === 'person') continue;
    const balance = computeBalance(account.openingBalanceMinor, entries, account.id);

    if (account.type === 'credit_card') {
      if (balance < 0) {
        cardDebtMinor += -balance;
      } else {
        assetsMinor += balance;
      }
    } else {
      assetsMinor += balance;
    }
  }

  const receivableMinor = debts?.receivableMinor ?? 0;
  const payableMinor = debts?.payableMinor ?? 0;

  return {
    assetsMinor,
    cardDebtMinor,
    receivableMinor,
    payableMinor,
    netMinor: assetsMinor - cardDebtMinor + receivableMinor - payableMinor,
  };
}
