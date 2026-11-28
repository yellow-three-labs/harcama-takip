import { and, eq, isNull } from 'drizzle-orm';
import { useLiveQuery } from 'drizzle-orm/expo-sqlite';
import { isValid, parseISO } from 'date-fns';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';

import AppButton from '@/src/components/AppButton';
import { updateTransaction } from '@/src/db/repositories/transactions';
import {
  installmentPlans,
  transactionSplits,
  transactions,
} from '@/src/db/schema';
import { useDatabase } from '@/src/features/bootstrap/DatabaseContext';
import { confirmDeleteTransaction } from '@/src/features/transactions/confirmDeleteTransaction';
import TransactionForm, {
  type TransactionFormInitial,
} from '@/src/features/transactions/TransactionForm';

function toDate(value: Date | string): Date {
  const date = typeof value === 'string' ? parseISO(value) : value;
  return isValid(date) ? date : new Date();
}

export default function IslemDuzenlemeEkrani() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const db = useDatabase();

  const { data: transactionRows } = useLiveQuery(
    db
      .select()
      .from(transactions)
      .where(and(eq(transactions.id, id), isNull(transactions.deletedAt))),
    [db, id],
  );
  const { data: splitRows } = useLiveQuery(
    db
      .select()
      .from(transactionSplits)
      .where(and(eq(transactionSplits.transactionId, id), isNull(transactionSplits.deletedAt))),
    [db, id],
  );
  const planId = transactionRows?.[0]?.installmentPlanId ?? '';
  const { data: planRows } = useLiveQuery(
    db
      .select()
      .from(installmentPlans)
      .where(and(eq(installmentPlans.id, planId), isNull(installmentPlans.deletedAt))),
    [db, planId],
  );

  if (transactionRows === undefined || splitRows === undefined || planRows === undefined) {
    return (
      <View style={styles.center}>
        <ActivityIndicator />
        <Text style={styles.message}>İşlem yükleniyor…</Text>
      </View>
    );
  }

  const transaction = transactionRows[0];
  if (!transaction) {
    return (
      <View style={styles.center}>
        <Text style={styles.message}>İşlem bulunamadı.</Text>
      </View>
    );
  }

  const plan = planRows[0];
  const initial: TransactionFormInitial = {
    type: transaction.type,
    accountId: transaction.accountId,
    toAccountId: transaction.toAccountId,
    amountMinor: transaction.amountMinor,
    categoryId: transaction.categoryId,
    date: toDate(transaction.date),
    note: transaction.note ?? '',
    splits: (splitRows ?? []).map((split) => ({
      categoryId: split.categoryId,
      amountMinor: split.amountMinor,
      note: split.note,
    })),
    installment: plan
      ? { count: plan.count, interestMinor: plan.interestMinor }
      : null,
  };

  return (
    <TransactionForm
      initial={initial}
      saveLabel="Değişiklikleri kaydet"
      onSave={async (input) => {
        await updateTransaction(db, transaction.id, input);
        router.back();
      }}
      footer={
        <View style={styles.deleteArea}>
          <AppButton
            title="İşlemi sil"
            danger
            onPress={() => confirmDeleteTransaction(db, transaction.id, () => router.back())}
          />
        </View>
      }
    />
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12, padding: 24 },
  message: { fontSize: 15, textAlign: 'center', color: '#4b5563' },
  deleteArea: { marginTop: 20 },
});
