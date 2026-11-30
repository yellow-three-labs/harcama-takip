import { Ionicons } from '@expo/vector-icons';
import { useLiveQuery } from 'drizzle-orm/expo-sqlite';
import { isNull } from 'drizzle-orm';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import {
  activeMoneyAccountsQuery,
  archiveAccount,
  archivedAccountsQuery,
  createAccount,
  unarchiveAccount,
} from '@/src/db/repositories/accounts';
import { transactions as transactionsTable } from '@/src/db/schema';
import { computeBalance } from '@/src/domain/balance';
import { formatTRY } from '@/src/domain/money';
import AccountForm from '@/src/features/accounts/AccountForm';
import { confirmDeleteAccount } from '@/src/features/accounts/confirmDeleteAccount';
import CardStatementLines from '@/src/features/cards/CardStatementLines';
import { useCardStatements } from '@/src/features/cards/useCardStatements';
import { useDatabase } from '@/src/features/bootstrap/DatabaseContext';
import { useTrashSummary } from '@/src/features/trash/useTrashSummary';
import { toUserMessage } from '@/src/lib/errors';

const TYPE_LABELS = {
  cash: 'Nakit',
  bank: 'Banka',
  credit_card: 'Kredi kartı',
  person: 'Kişi',
} as const;

type AccountType = Exclude<keyof typeof TYPE_LABELS, 'person'>;

export default function HesaplarEkrani() {
  const db = useDatabase();
  const router = useRouter();
  const { count: trashCount } = useTrashSummary();
  const [showArchived, setShowArchived] = useState(false);

  const { data: accountRows } = useLiveQuery(activeMoneyAccountsQuery(db), [db]);
  const { data: archivedRows } = useLiveQuery(archivedAccountsQuery(db), [db]);
  const { data: transactionRows } = useLiveQuery(
    db.select().from(transactionsTable).where(isNull(transactionsTable.deletedAt)),
    [db],
  );
  const entries = transactionRows ?? [];
  const archivedList = archivedRows ?? [];
  const statements = useCardStatements(accountRows ?? []);

  function openEdit(accountId: string) {
    router.push(`/account/${accountId}`);
  }

  async function handleUnarchive(accountId: string) {
    try {
      await unarchiveAccount(db, accountId);
    } catch (cause) {
      Alert.alert('Arşivden çıkarılamadı', toUserMessage(cause));
    }
  }

  function confirmDelete(accountId: string, accountName: string) {
    const related = entries.filter(
      (entry) => entry.accountId === accountId || entry.toAccountId === accountId,
    );
    confirmDeleteAccount(
      db,
      accountId,
      accountName,
      related.length,
      related.some((entry) => entry.type === 'transfer'),
    );
  }

  function openAccountMenu(accountId: string, accountName: string) {
    Alert.alert('Hesap seçenekleri', `"${accountName}" hesabı için işlem seçin.`, [
      { text: 'Düzenle', onPress: () => openEdit(accountId) },
      {
        text: 'Arşivle',
        onPress: () => {
          void archiveAccount(db, accountId).catch((cause: unknown) =>
            Alert.alert('Arşivlenemedi', toUserMessage(cause)),
          );
        },
      },
      {
        text: 'Sil',
        style: 'destructive',
        onPress: () => confirmDelete(accountId, accountName),
      },
      { text: 'Vazgeç', style: 'cancel' },
    ]);
  }

  return (
    <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
      <Text style={styles.heading}>Hesaplar</Text>
      {(accountRows ?? []).map((account) => {
        const balance = computeBalance(account.openingBalanceMinor, entries, account.id);
        const isCard = account.type === 'credit_card';
        const statement = isCard ? statements.get(account.id) : undefined;

        return (
          <View key={account.id} style={styles.account}>
            <Pressable
              style={styles.accountInfo}
              onPress={() => openEdit(account.id)}
              onLongPress={() => openAccountMenu(account.id, account.name)}
              delayLongPress={500}>
              <Text style={styles.accountName}>{account.name}</Text>
              <Text style={styles.accountType}>{TYPE_LABELS[account.type]}</Text>
              <Text style={styles.balance}>Bakiye: {formatTRY(balance)}</Text>
              {statement ? (
                <CardStatementLines statement={statement} style={styles.cardDetails} />
              ) : null}
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Hesap seçenekleri"
              hitSlop={8}
              onPress={() => openAccountMenu(account.id, account.name)}
              style={styles.menuButton}>
              <Ionicons name="ellipsis-vertical" size={20} color="#374151" />
            </Pressable>
          </View>
        );
      })}
      {(accountRows ?? []).length === 0 ? (
        <Text style={styles.empty}>Henüz hesap yok. İlk hesabınızı ekleyin.</Text>
      ) : null}

      {archivedList.length > 0 ? (
        <View style={styles.archivedSection}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Arşivlenmiş hesaplar (${archivedList.length})`}
            onPress={() => setShowArchived((current) => !current)}
            style={styles.archivedHeader}>
            <Text style={styles.archivedHeaderText}>
              Arşivlenmiş hesaplar ({archivedList.length})
            </Text>
            <Ionicons
              name={showArchived ? 'chevron-up-outline' : 'chevron-down-outline'}
              size={20}
              color="#6b7280"
            />
          </Pressable>
          {showArchived
            ? archivedList.map((account) => (
                <View key={account.id} style={styles.archivedRow}>
                  <Text style={styles.archivedName}>{account.name}</Text>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`${account.name} hesabını arşivden çıkar`}
                    onPress={() => void handleUnarchive(account.id)}
                    style={styles.unarchiveButton}>
                    <Text style={styles.unarchiveLabel}>Arşivden çıkar</Text>
                  </Pressable>
                </View>
              ))
            : null}
        </View>
      ) : null}

      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Silinenler (${trashCount})`}
        onPress={() => router.push('/trash')}
        style={styles.trashLink}>
        <Text style={styles.trashLinkText}>Silinenler ({trashCount})</Text>
        <Ionicons name="chevron-forward-outline" size={20} color="#6b7280" />
      </Pressable>

      <Text style={styles.heading}>Hesap ekle</Text>
      <AccountForm
        submitLabel="Hesap ekle"
        onSubmit={async (input) => {
          await createAccount(db, input);
        }}
      />
      <Text style={styles.hint}>
        Düzenlemek için hesaba dokunun; arşivlemek veya silmek için üç noktaya basın.
      </Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: 16, gap: 8, backgroundColor: '#ffffff' },
  heading: { fontSize: 18, fontWeight: '700', marginTop: 12 },
  account: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#e5e7eb',
    gap: 8,
  },
  accountInfo: { flex: 1, gap: 2 },
  menuButton: { padding: 6 },
  accountName: { fontSize: 15, fontWeight: '600' },
  accountType: { fontSize: 12, color: '#6b7280' },
  balance: { fontSize: 14 },
  cardDetails: { paddingVertical: 4, gap: 2 },
  empty: { color: '#6b7280', fontStyle: 'italic' },
  archivedSection: { marginTop: 12, borderRadius: 10, backgroundColor: '#f9fafb', padding: 10, gap: 8 },
  archivedHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  archivedHeaderText: { fontSize: 15, fontWeight: '700' },
  archivedRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  archivedName: { fontSize: 14, flexShrink: 1 },
  unarchiveButton: { paddingVertical: 6, paddingHorizontal: 10, borderRadius: 8, backgroundColor: '#e5e7eb' },
  unarchiveLabel: { fontSize: 13, fontWeight: '600' },
  trashLink: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 12,
    marginTop: 8,
    borderTopWidth: 1,
    borderTopColor: '#e5e7eb',
  },
  trashLinkText: { fontSize: 15, fontWeight: '600', color: '#b91c1c' },
  input: { borderWidth: 1, borderColor: '#d1d5db', borderRadius: 8, padding: 12, fontSize: 15 },
  row: { flexDirection: 'row', gap: 6, flexWrap: 'wrap' },
  hint: { fontSize: 12, color: '#6b7280' },
});
