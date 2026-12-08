import { useLiveQuery } from 'drizzle-orm/expo-sqlite';
import { format } from 'date-fns';
import { tr } from 'date-fns/locale';
import { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import AppButton from '@/src/components/AppButton';
import { Card } from '@/src/components/Card';
import { ListRow } from '@/src/components/ListRow';
import {
  purgeAccount,
  purgeAll,
  restoreAccount,
} from '@/src/db/repositories/accounts';
import {
  purgeTransaction,
  restoreTransaction,
} from '@/src/db/repositories/transactions';
import {
  accounts as accountsTable,
  categories as categoriesTable,
  transactionSplits as splitsTable,
} from '@/src/db/schema';
import { formatTRY } from '@/src/domain/money';
import { useDatabase } from '@/src/features/bootstrap/DatabaseContext';
import {
  buildSplitCategoryNames,
  transactionTitle,
} from '@/src/features/transactions/transactionTitle';
import { useTrashSummary } from '@/src/features/trash/useTrashSummary';
import { toUserMessage } from '@/src/lib/errors';
import { useTheme } from '@/src/theme';

const ACCOUNT_TYPES = {
  cash: 'Nakit',
  bank: 'Banka',
  credit_card: 'Kredi kartı',
  person: 'Kişi',
} as const;

function deletedDate(value: Date | string | null): string {
  const date = new Date(value ?? Date.now());
  return format(date, 'd MMMM yyyy', { locale: tr });
}

export default function SilinenlerEkrani() {
  const { theme } = useTheme();
  const db = useDatabase();
  const { accounts, transactions, counts, cashbackByParent, count } = useTrashSummary();
  const { data: allAccounts } = useLiveQuery(db.select().from(accountsTable), [db]);
  const { data: allCategories } = useLiveQuery(db.select().from(categoriesTable), [db]);
  const { data: allSplits } = useLiveQuery(db.select().from(splitsTable), [db]);
  const [busy, setBusy] = useState(false);

  // Silinmiş hesap/kategori adları da görünsün diye tüm satırlar okunur.
  const accountNames = useMemo(
    () => new Map((allAccounts ?? []).map((account) => [account.id, account.name])),
    [allAccounts],
  );
  const personIds = useMemo(
    () => new Set((allAccounts ?? []).filter((account) => account.type === 'person').map((account) => account.id)),
    [allAccounts],
  );
  const categoryNames = useMemo(
    () => new Map((allCategories ?? []).map((category) => [category.id, category.name])),
    [allCategories],
  );
  const splitCategories = useMemo(
    () => buildSplitCategoryNames(allSplits ?? [], categoryNames),
    [allSplits, categoryNames],
  );

  function confirmPurge(title: string, action: () => Promise<void>) {
    Alert.alert(title, 'Bu kayıt kalıcı olarak silinecek ve geri alınamaz.', [
      { text: 'Vazgeç', style: 'cancel' },
      {
        text: 'Kalıcı sil',
        style: 'destructive',
        onPress: () => {
          void action().catch((cause: unknown) =>
            Alert.alert('Kalıcı silinemedi', toUserMessage(cause)),
          );
        },
      },
    ]);
  }

  async function run(action: () => Promise<void>) {
    setBusy(true);
    try {
      await action();
    } catch (cause) {
      Alert.alert('İşlem tamamlanamadı', toUserMessage(cause));
    } finally {
      setBusy(false);
    }
  }

  function rowActions(
    onRestore: () => void,
    purgeTitle: string,
    purge: () => Promise<void>,
  ) {
    return (
      <View style={styles.actions}>
        <AppButton title="Geri al" disabled={busy} onPress={onRestore} />
        <AppButton
          title="Kalıcı sil"
          danger
          disabled={busy}
          onPress={() => confirmPurge(purgeTitle, purge)}
        />
      </View>
    );
  }

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: theme.colors.background }}
      contentContainerStyle={[styles.container, { backgroundColor: theme.colors.background }]}>
      {busy ? <ActivityIndicator color={theme.colors.primary} /> : null}

      {count === 0 ? (
        <Text style={[styles.empty, { color: theme.colors.textMuted }]}>Silinen kayıt yok.</Text>
      ) : (
        <>
          {accounts.length > 0 ? (
            <View style={styles.section}>
              <Text style={[styles.sectionTitle, { color: theme.colors.textMuted }]}>Hesaplar</Text>
              <Card style={styles.listCard}>
                {accounts.map((account, index) => (
                  <ListRow
                    key={account.id}
                    title={account.name}
                    subtitle={`${ACCOUNT_TYPES[account.type]} · ${deletedDate(account.deletedAt)} · Bağlı işlem: ${counts.get(account.id) ?? 0}`}
                    value={rowActions(
                      () => void run(() => restoreAccount(db, account.id)),
                      'Hesabı kalıcı sil',
                      () => purgeAccount(db, account.id),
                    )}
                    last={index === accounts.length - 1}
                  />
                ))}
              </Card>
            </View>
          ) : null}

          {transactions.length > 0 ? (
            <View style={styles.section}>
              <Text style={[styles.sectionTitle, { color: theme.colors.textMuted }]}>İşlemler</Text>
              <Card style={styles.listCard}>
                {transactions.map((transaction, index) => {
                  const cashback = cashbackByParent.get(transaction.id) ?? null;
                  return (
                  <ListRow
                    key={transaction.id}
                    title={transactionTitle(
                      transaction,
                      accountNames,
                      categoryNames,
                      splitCategories,
                      personIds,
                    )}
                    subtitle={`${accountNames.get(transaction.accountId) ?? 'Bilinmeyen hesap'} · ${formatTRY(transaction.amountMinor)} · ${deletedDate(transaction.deletedAt)}${cashback ? ` · İade ${formatTRY(cashback.amountMinor)}` : ''}`}
                    value={rowActions(
                      () => void run(() => restoreTransaction(db, transaction.id)),
                      'İşlemi kalıcı sil',
                      () => purgeTransaction(db, transaction.id),
                    )}
                    last={index === transactions.length - 1}
                  />
                  );
                })}
              </Card>
            </View>
          ) : null}

          <AppButton
            title="Tümünü kalıcı sil"
            danger
            disabled={busy}
            onPress={() => confirmPurge('Tümünü kalıcı sil', () => purgeAll(db))}
          />
        </>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: 16, gap: 16 },
  section: { gap: 8 },
  sectionTitle: { fontSize: 13, fontWeight: '700', textTransform: 'uppercase' },
  listCard: { padding: 0 },
  actions: { gap: 6 },
  empty: { fontStyle: 'italic' },
});
