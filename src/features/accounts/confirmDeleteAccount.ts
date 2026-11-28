import { Alert } from 'react-native';

import type { AppDatabase } from '@/src/db/client';
import { trashAccount } from '@/src/db/repositories/accounts';
import { toUserMessage } from '@/src/lib/errors';

/** İşlem sayısı sıfırken "ve 0 işlemi" denmez; açıklama her hâlde görünür. */
export function accountDeleteMessage(
  accountName: string,
  relatedCount: number,
  hasTransfer: boolean,
): string {
  const base =
    relatedCount === 0
      ? `"${accountName}" Silinenler'e taşınacak. Oradan geri alabilirsiniz.`
      : `"${accountName}" ve ${relatedCount} işlemi Silinenler'e taşınacak. Oradan geri alabilirsiniz.`;
  return hasTransfer
    ? `${base} Diğer hesaplarla yapılan transferler de silinir.`
    : base;
}

/**
 * Hesap seçenekleri diyaloğu kapandıktan sonra onayı açar. Android'de iç içe
 * Alert.alert çağrısı ikinci diyaloğun mesajını gizleyebilir.
 */
export function confirmDeleteAccount(
  db: AppDatabase,
  accountId: string,
  accountName: string,
  relatedCount: number,
  hasTransfer: boolean,
): void {
  const message = accountDeleteMessage(accountName, relatedCount, hasTransfer);
  setTimeout(() => {
    Alert.alert('Hesabı sil', message, [
      { text: 'Vazgeç', style: 'cancel' },
      {
        text: 'Sil',
        style: 'destructive',
        onPress: () => {
          void trashAccount(db, accountId).catch((cause: unknown) =>
            Alert.alert('Silinemedi', toUserMessage(cause)),
          );
        },
      },
    ]);
  }, 0);
}
