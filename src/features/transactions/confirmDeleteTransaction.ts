import { Alert } from 'react-native';

import type { AppDatabase } from '@/src/db/client';
import {
  getPaidInstallmentInfo,
  softDeleteTransaction,
  type TransactionDeleteMode,
} from '@/src/db/repositories/transactions';
import { toUserMessage } from '@/src/lib/errors';

/**
 * Liste ve düzenleme ekranının aynı onay metniyle silme kullanması için ortak akış.
 * Ödenmiş taksidi olan işlemde "tamamen sil" ile "iade / iptal" ayrılır; diğer
 * işlemlerde tek "Sil" onayı hiç girilmemiş gibi siler.
 */
export function confirmDeleteTransaction(
  db: AppDatabase,
  id: string,
  onDeleted?: () => void,
): void {
  const today = new Date();

  function runDelete(mode: TransactionDeleteMode) {
    void softDeleteTransaction(db, id, today, mode)
      .then(() => onDeleted?.())
      .catch((cause: unknown) => Alert.alert('Silinemedi', toUserMessage(cause)));
  }

  void getPaidInstallmentInfo(db, id, today)
    .then((info) => {
      if (info && info.paidCount > 0) {
        Alert.alert(
          'Taksitli işlemi sil',
          `${info.count} taksitten ${info.paidCount} tanesi ödendi. Ne yapmak istiyorsunuz?`,
          [
            { text: 'Vazgeç', style: 'cancel' },
            {
              text: 'Yanlış girdim, tamamen sil',
              style: 'destructive',
              onPress: () => runDelete('erase'),
            },
            { text: 'İade / iptal', onPress: () => runDelete('refund') },
          ],
        );
        return;
      }

      Alert.alert('İşlemi sil', 'Bu işlem silinecek.', [
        { text: 'Vazgeç', style: 'cancel' },
        {
          text: 'Sil',
          style: 'destructive',
          onPress: () => runDelete('erase'),
        },
      ]);
    })
    .catch((cause: unknown) => Alert.alert('Silinemedi', toUserMessage(cause)));
}
