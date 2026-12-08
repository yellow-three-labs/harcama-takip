import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, StyleSheet, Text, View } from 'react-native';

import AppButton from '@/src/components/AppButton';
import { getRule, softDeleteRule, updateRule } from '@/src/db/repositories/recurring';
import type { RecurringRule } from '@/src/db/schema';
import { useDatabase } from '@/src/features/bootstrap/DatabaseContext';
import RecurringRuleForm, { type RecurringRuleFormInitial } from '@/src/features/recurring/RecurringRuleForm';
import { toUserMessage } from '@/src/lib/errors';
import { useTheme } from '@/src/theme';

type LoadState =
  | { status: 'loading' }
  | { status: 'ready'; rule: RecurringRule | null }
  | { status: 'error'; message: string };

export default function KuralDuzenleEkrani() {
  const { theme } = useTheme();
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const db = useDatabase();
  const [state, setState] = useState<LoadState>({ status: 'loading' });

  useEffect(() => {
    let active = true;
    void getRule(db, id)
      .then((rule) => {
        if (active) setState({ status: 'ready', rule });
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
      </View>
    );
  }
  if (state.status === 'error' || !state.rule) {
    return (
      <View style={[styles.center, { backgroundColor: theme.colors.background }]}>
        <Text style={{ color: theme.colors.text }}>{state.status === 'error' ? state.message : 'Kural bulunamadı.'}</Text>
      </View>
    );
  }

  const rule = state.rule;
  const initial: RecurringRuleFormInitial = {
    name: rule.name,
    type: rule.type,
    accountId: rule.accountId,
    toAccountId: rule.toAccountId,
    categoryId: rule.categoryId,
    amountMinor: rule.amountMinor,
    note: rule.note,
    frequency: rule.frequency,
    dayOfMonth: rule.dayOfMonth,
    weekday: rule.weekday,
    monthOfYear: rule.monthOfYear,
    nextDueDate: rule.nextDueDate,
    endDate: rule.endDate,
    paused: rule.paused,
  };

  return (
    <RecurringRuleForm
      initial={initial}
      saveLabel="Değişiklikleri kaydet"
      onSave={async (input) => {
        await updateRule(db, rule.id, input);
        router.back();
      }}
      footer={
        <View style={styles.deleteArea}>
          <AppButton
            title="Kuralı sil"
            danger
            onPress={() => {
              Alert.alert('Kural silinsin mi?', 'Bu kural silinecek. Daha önce oluşturulan işlemler kalır.', [
                { text: 'Vazgeç', style: 'cancel' },
                {
                  text: 'Sil',
                  style: 'destructive',
                  onPress: () => {
                    void softDeleteRule(db, rule.id)
                      .then(() => router.back())
                      .catch((cause: unknown) => Alert.alert('Silinemedi', toUserMessage(cause)));
                  },
                },
              ]);
            }}
          />
        </View>
      }
    />
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  deleteArea: { marginTop: 20 },
});
