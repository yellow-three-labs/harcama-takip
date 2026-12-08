import { isValid, parseISO } from 'date-fns';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';

import AppButton from '@/src/components/AppButton';
import {
  loadTransactionForEdit,
  updateTransaction,
  type TransactionForEdit,
} from '@/src/db/repositories/transactions';
import { useDatabase } from '@/src/features/bootstrap/DatabaseContext';
import { confirmDeleteTransaction } from '@/src/features/transactions/confirmDeleteTransaction';
import TransactionForm, {
  type TransactionFormInitial,
} from '@/src/features/transactions/TransactionForm';
import { toUserMessage } from '@/src/lib/errors';
import { useTheme } from '@/src/theme';

type LoadState =
  | { status: 'loading' }
  | { status: 'ready'; data: TransactionForEdit | null }
  | { status: 'error'; message: string };

function toDate(value: Date | string): Date {
  const date = typeof value === 'string' ? parseISO(value) : value;
  return isValid(date) ? date : new Date();
}

export default function IslemDuzenlemeEkrani() {
  const { theme } = useTheme();
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const db = useDatabase();
  const [state, setState] = useState<LoadState>({ status: 'loading' });

  useEffect(() => {
    let active = true;
    setState({ status: 'loading' });
    void loadTransactionForEdit(db, id)
      .then((data) => {
        if (active) setState({ status: 'ready', data });
      })
      .catch((cause: unknown) => {
        if (active) setState({ status: 'error', message: toUserMessage(cause) });
      });
    return () => {
      active = false;
    };
  }, [db, id]);

  if (state.status === 'loading') {
    return (
      <View style={[styles.center, { backgroundColor: theme.colors.background }]}>
        <ActivityIndicator color={theme.colors.primary} />
        <Text style={[styles.message, { color: theme.colors.textMuted }]}>İşlem yükleniyor…</Text>
      </View>
    );
  }

  if (state.status === 'error') {
    return (
      <View style={[styles.center, { backgroundColor: theme.colors.background }]}>
        <Text style={[styles.message, { color: theme.colors.text }]}>{state.message}</Text>
      </View>
    );
  }

  const loaded = state.data;
  if (!loaded) {
    return (
      <View style={[styles.center, { backgroundColor: theme.colors.background }]}>
        <Text style={[styles.message, { color: theme.colors.text }]}>İşlem bulunamadı.</Text>
      </View>
    );
  }

  const { transaction, splits, plan, cashback } = loaded;
  const initial: TransactionFormInitial = {
    type: transaction.type,
    accountId: transaction.accountId,
    toAccountId: transaction.toAccountId,
    amountMinor: transaction.amountMinor,
    categoryId: transaction.categoryId,
    date: toDate(transaction.date),
    note: transaction.note ?? '',
    splits: splits.map((split) => ({
      categoryId: split.categoryId,
      amountMinor: split.amountMinor,
      note: split.note,
    })),
    installment: plan ? { count: plan.count, interestMinor: plan.interestMinor } : null,
    cashbackMinor: cashback?.amountMinor ?? null,
  };

  return (
    <TransactionForm
      key={`${transaction.id}-${new Date(transaction.updatedAt).getTime()}`}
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
  message: { fontSize: 15, textAlign: 'center' },
  deleteArea: { marginTop: 20 },
});