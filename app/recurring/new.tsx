import { router } from 'expo-router';

import { createRule } from '@/src/db/repositories/recurring';
import { useDatabase } from '@/src/features/bootstrap/DatabaseContext';
import RecurringRuleForm from '@/src/features/recurring/RecurringRuleForm';

export default function YeniKuralEkrani() {
  const db = useDatabase();

  return (
    <RecurringRuleForm
      saveLabel="Kaydet"
      onSave={async (input) => {
        await createRule(db, input);
        router.back();
      }}
    />
  );
}
