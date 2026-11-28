import { Alert } from 'react-native';

import type { AppDatabase } from '@/src/db/client';
import { softDeleteTransaction } from '@/src/db/repositories/transactions';
import { toUserMessage } from '@/src/lib/errors';

/** Liste ve düzenleme ekranının aynı onay metniyle silme kullanması için ortak akış. */
export function confirmDeleteTransaction(
  db: AppDatabase,
  id: string,
  onDeleted?: () => void,
): void {
  Alert.alert('İşlemi sil', 'Bu işlem silinecek. Taksitliyse kalan taksitler iptal edilir.', [
    { text: 'Vazgeç', style: 'cancel' },
    {
      text: 'Sil',
      style: 'destructive',
      onPress: () => {
        void softDeleteTransaction(db, id)
          .then(() => onDeleted?.())
          .catch((cause: unknown) => Alert.alert('Silinemedi', toUserMessage(cause)));
      },
    },
  ]);
}
