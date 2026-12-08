import { eq } from 'drizzle-orm';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';

import KeyboardAwareScrollView from '@/src/components/KeyboardAwareScrollView';

import { updateAccount } from '@/src/db/repositories/accounts';
import { accounts, type Account } from '@/src/db/schema';
import AccountForm, { type AccountFormInitial } from '@/src/features/accounts/AccountForm';
import { useDatabase } from '@/src/features/bootstrap/DatabaseContext';
import { toUserMessage } from '@/src/lib/errors';
import { useTheme } from '@/src/theme';

type LoadState =
  | { status: 'loading' }
  | { status: 'ready'; data: Account | null }
  | { status: 'error'; message: string };

export default function HesapDuzenleEkrani() {
  const { theme } = useTheme();
  const { id } = useLocalSearchParams<{ id: string }>();
  const db = useDatabase();
  const router = useRouter();
  const [state, setState] = useState<LoadState>({ status: 'loading' });

  useEffect(() => {
    let active = true;
    setState({ status: 'loading' });
    void db
      .select()
      .from(accounts)
      .where(eq(accounts.id, id))
      .then((rows) => {
        if (active) setState({ status: 'ready', data: rows[0] ?? null });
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
        <Text style={[styles.message, { color: theme.colors.textMuted }]}>Hesap yükleniyor…</Text>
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

  const account = state.data;
  if (!account || account.type === 'person') {
    return (
      <View style={[styles.center, { backgroundColor: theme.colors.background }]}>
        <Text style={[styles.message, { color: theme.colors.text }]}>Hesap bulunamadı.</Text>
      </View>
    );
  }

  const initial: AccountFormInitial = {
    name: account.name,
    type: account.type,
    openingBalanceMinor: account.openingBalanceMinor,
    statementDay: account.statementDay ?? null,
    dueDay: account.dueDay ?? null,
    creditLimitMinor: account.creditLimitMinor ?? null,
  };

  return (
    <KeyboardAwareScrollView
      style={{ flex: 1, backgroundColor: theme.colors.background }}
      contentContainerStyle={[styles.container, { backgroundColor: theme.colors.background }]}
      keyboardShouldPersistTaps="handled">
      <AccountForm
        initial={initial}
        lockedType
        submitLabel="Kaydet"
        onSubmit={async (input) => {
          await updateAccount(db, account.id, input);
          router.back();
        }}
      />
    </KeyboardAwareScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: 16, gap: 8 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12, padding: 24 },
  message: { fontSize: 15, textAlign: 'center' },
});