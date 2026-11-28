import { router } from 'expo-router';

import { createTransaction } from '@/src/db/repositories/transactions';
import { useDatabase } from '@/src/features/bootstrap/DatabaseContext';
import TransactionForm from '@/src/features/transactions/TransactionForm';

export default function YeniIslemEkrani() {
  const db = useDatabase();

  return (
    <TransactionForm
      saveLabel="Kaydet"
      onSave={async (input) => {
        await createTransaction(db, input);
        router.back();
      }}
    />
  );
}
