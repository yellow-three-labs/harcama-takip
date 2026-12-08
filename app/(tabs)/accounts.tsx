import { Ionicons } from '@expo/vector-icons';
import { useLiveQuery } from 'drizzle-orm/expo-sqlite';
import { isNull } from 'drizzle-orm';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';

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
import { useRefundEntries } from '@/src/features/transactions/useRefundEntries';
import { useDatabase } from '@/src/features/bootstrap/DatabaseContext';
import { useTrashSummary } from '@/src/features/trash/useTrashSummary';
import { toUserMessage } from '@/src/lib/errors';
import { Card } from '@/src/components/Card';
import KeyboardAwareScrollView from '@/src/components/KeyboardAwareScrollView';
import { ListRow } from '@/src/components/ListRow';
import { MoneyText } from '@/src/components/MoneyText';
import AppButton from '@/src/components/AppButton';
import { useTheme } from '@/src/theme';

const TYPE_LABELS = {
  cash: 'Nakit',
  bank: 'Banka',
  credit_card: 'Kredi kartı',
  person: 'Kişi',
} as const;

const ACCOUNT_ICONS = {
  cash: 'cash-outline',
  bank: 'business-outline',
  credit_card: 'card-outline',
  person: 'person-outline',
} as const;

type AccountType = Exclude<keyof typeof TYPE_LABELS, 'person'>;

export default function HesaplarEkrani() {
  const { theme } = useTheme();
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
  const refundEntries = useRefundEntries();
  const ledgerEntries = [...entries, ...refundEntries];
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
      <KeyboardAwareScrollView
        style={{ flex: 1, backgroundColor: theme.colors.background }}
        contentContainerStyle={[styles.container, { backgroundColor: theme.colors.background }]}
        keyboardShouldPersistTaps="handled">
        <Card>
        {(accountRows ?? []).map((account, index) => {
          const balance = computeBalance(account.openingBalanceMinor, ledgerEntries, account.id);
          const isCard = account.type === 'credit_card';
          const statement = isCard ? statements.get(account.id) : undefined;
          const iconName = ACCOUNT_ICONS[account.type] ?? 'wallet-outline';

          return (
            <View key={account.id} style={styles.accountRowContainer}>
              <ListRow
                left={<Ionicons name={iconName} size={22} color={theme.colors.primary} />}
                title={account.name}
                subtitle={TYPE_LABELS[account.type]}
                value={
                  <>
                    <MoneyText amountMinor={balance} tone="signed" size="md" />
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Hesap seçenekleri"
                      hitSlop={8}
                      onPress={() => openAccountMenu(account.id, account.name)}
                      style={styles.menuButton}>
                      <Ionicons name="ellipsis-vertical" size={18} color={theme.colors.textMuted} />
                    </Pressable>
                  </>
                }
                onPress={() => openEdit(account.id)}
                onLongPress={() => openAccountMenu(account.id, account.name)}
                last={index === (accountRows ?? []).length - 1}
              />
              {statement ? (
                <CardStatementLines statement={statement} theme={theme} />
              ) : null}
            </View>
          );
        })}
      </Card>
      {(accountRows ?? []).length === 0 ? (
        <Text style={[styles.empty, { color: theme.colors.textMuted }]}>Henüz hesap yok. İlk hesabınızı ekleyin.</Text>
      ) : null}

      {archivedList.length > 0 ? (
        <Card style={styles.archivedSection}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Arşivlenmiş hesaplar (${archivedList.length})`}
            onPress={() => setShowArchived((current) => !current)}
            style={styles.archivedHeader}>
            <Text style={[styles.archivedHeaderText, { color: theme.colors.text }]}>
              Arşivlenmiş hesaplar ({archivedList.length})
            </Text>
            <Ionicons
              name={showArchived ? 'chevron-up-outline' : 'chevron-down-outline'}
              size={20}
              color={theme.colors.textMuted}
            />
          </Pressable>
          {showArchived
            ? archivedList.map((account, index) => (
                <ListRow
                  key={account.id}
                  title={account.name}
                  value={<AppButton title="Arşivden çıkar" onPress={() => void handleUnarchive(account.id)} />}
                  last={index === archivedList.length - 1}
                />
              ))
            : null}
        </Card>
      ) : null}

      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Silinenler (${trashCount})`}
        onPress={() => router.push('/trash')}
        style={[styles.trashLink, { borderTopColor: theme.colors.border }]}>
        <Text style={[styles.trashLinkText, { color: theme.colors.danger }]}>Silinenler ({trashCount})</Text>
        <Ionicons name="chevron-forward-outline" size={20} color={theme.colors.textMuted} />
      </Pressable>

      <Text style={[styles.heading, { color: theme.colors.text }]}>Hesap ekle</Text>
      <Card>
        <AccountForm
          submitLabel="Hesap ekle"
          onSubmit={async (input) => {
            await createAccount(db, input);
          }}
        />
      </Card>
      <Text style={[styles.hint, { color: theme.colors.textMuted }]}>
        Düzenlemek için hesaba dokunun; arşivlemek veya silmek için üç noktaya basın.
      </Text>
    </KeyboardAwareScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: 16, gap: 16 },
  heading: { fontSize: 18, fontWeight: '700', marginTop: 12 },
  accountRowContainer: { gap: 0 },
  menuButton: { padding: 4 },
  empty: { fontStyle: 'italic' },
  archivedSection: { padding: 0 },
  archivedHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: 16 },
  archivedHeaderText: { fontSize: 15, fontWeight: '700' },
  trashLink: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 12,
    marginTop: 8,
    borderTopWidth: 1,
  },
  trashLinkText: { fontSize: 15, fontWeight: '600' },
  hint: { fontSize: 12 },
});