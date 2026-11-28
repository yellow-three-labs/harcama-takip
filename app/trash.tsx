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
  const db = useDatabase();
  const { accounts, transactions, counts, count } = useTrashSummary();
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

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Text style={styles.heading}>Silinenler</Text>
      {busy ? <ActivityIndicator /> : null}

      {count === 0 ? (
        <Text style={styles.empty}>Silinen kayıt yok.</Text>
      ) : (
        <>
          {accounts.length > 0 ? (
            <View style={styles.section}>
              <Text style={styles.sectionTitle}>Hesaplar</Text>
              {accounts.map((account) => (
                <View key={account.id} style={styles.row}>
                  <View style={styles.info}>
                    <Text style={styles.name}>{account.name}</Text>
                    <Text style={styles.detail}>
                      {ACCOUNT_TYPES[account.type]} · {deletedDate(account.deletedAt)}
                    </Text>
                    <Text style={styles.detail}>Bağlı işlem: {counts.get(account.id) ?? 0}</Text>
                  </View>
                  <View style={styles.actions}>
                    <AppButton
                      title="Geri al"
                      disabled={busy}
                      onPress={() => void run(() => restoreAccount(db, account.id))}
                    />
                    <AppButton
                      title="Kalıcı sil"
                      danger
                      disabled={busy}
                      onPress={() =>
                        confirmPurge('Hesabı kalıcı sil', () => purgeAccount(db, account.id))
                      }
                    />
                  </View>
                </View>
              ))}
            </View>
          ) : null}

          {transactions.length > 0 ? (
            <View style={styles.section}>
              <Text style={styles.sectionTitle}>İşlemler</Text>
              {transactions.map((transaction) => (
                <View key={transaction.id} style={styles.row}>
                  <View style={styles.info}>
                    <Text style={styles.name}>
                      {transactionTitle(
                        transaction,
                        accountNames,
                        categoryNames,
                        splitCategories,
                        personIds,
                      )}
                    </Text>
                    <Text style={styles.detail}>
                      {accountNames.get(transaction.accountId) ?? 'Bilinmeyen hesap'} ·{' '}
                      {formatTRY(transaction.amountMinor)} · {deletedDate(transaction.deletedAt)}
                    </Text>
                  </View>
                  <View style={styles.actions}>
                    <AppButton
                      title="Geri al"
                      disabled={busy}
                      onPress={() => void run(() => restoreTransaction(db, transaction.id))}
                    />
                    <AppButton
                      title="Kalıcı sil"
                      danger
                      disabled={busy}
                      onPress={() =>
                        confirmPurge('İşlemi kalıcı sil', () => purgeTransaction(db, transaction.id))
                      }
                    />
                  </View>
                </View>
              ))}
            </View>
          ) : null}

          <AppButton
            title="Tümünü kalıcı sil"
            danger
            disabled={busy}
            onPress={() =>
              confirmPurge('Tümünü kalıcı sil', () => purgeAll(db))
            }
          />
        </>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: 16, gap: 12, backgroundColor: '#ffffff' },
  heading: { fontSize: 20, fontWeight: '700' },
  section: { gap: 8 },
  sectionTitle: { fontSize: 16, fontWeight: '700', marginTop: 8 },
  row: {
    flexDirection: 'row',
    gap: 8,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#e5e7eb',
  },
  info: { flex: 1, gap: 2 },
  name: { fontSize: 15, fontWeight: '600' },
  detail: { fontSize: 12, color: '#6b7280' },
  actions: { gap: 6 },
  empty: { color: '#6b7280', fontStyle: 'italic' },
});
