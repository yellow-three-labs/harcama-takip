import { Ionicons } from '@expo/vector-icons';
import { useLiveQuery } from 'drizzle-orm/expo-sqlite';
import { and, eq, isNull } from 'drizzle-orm';
import { format } from 'date-fns';
import { tr } from 'date-fns/locale';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import AppButton from '@/src/components/AppButton';
import {
  accountInputSchema,
  archiveAccount,
  createAccount,
  trashAccount,
  unarchiveAccount,
} from '@/src/db/repositories/accounts';
import {
  accounts as accountsTable,
  transactions as transactionsTable,
} from '@/src/db/schema';
import { computeBalance } from '@/src/domain/balance';
import { formatTRY, parseTRY } from '@/src/domain/money';
import { useCardStatements } from '@/src/features/cards/useCardStatements';
import { useDatabase } from '@/src/features/bootstrap/DatabaseContext';
import { useTrashSummary } from '@/src/features/trash/useTrashSummary';
import { toUserMessage } from '@/src/lib/errors';

const TYPE_LABELS = {
  cash: 'Nakit',
  bank: 'Banka',
  credit_card: 'Kredi kartı',
} as const;

type AccountType = keyof typeof TYPE_LABELS;

export default function HesaplarEkrani() {
  const db = useDatabase();
  const router = useRouter();
  const { count: trashCount } = useTrashSummary();
  const [name, setName] = useState('');
  const [type, setType] = useState<AccountType>('bank');
  const [opening, setOpening] = useState('0');
  const [statementDay, setStatementDay] = useState('');
  const [dueDay, setDueDay] = useState('');
  const [limit, setLimit] = useState('');
  const [saving, setSaving] = useState(false);
  const [showArchived, setShowArchived] = useState(false);

  const { data: accountRows } = useLiveQuery(
    db
      .select()
      .from(accountsTable)
      .where(and(isNull(accountsTable.deletedAt), eq(accountsTable.archived, false))),
    [db],
  );
  const { data: archivedRows } = useLiveQuery(
    db
      .select()
      .from(accountsTable)
      .where(and(isNull(accountsTable.deletedAt), eq(accountsTable.archived, true))),
    [db],
  );
  const { data: transactionRows } = useLiveQuery(
    db.select().from(transactionsTable).where(isNull(transactionsTable.deletedAt)),
    [db],
  );
  const entries = transactionRows ?? [];
  const archivedList = archivedRows ?? [];
  const statements = useCardStatements(accountRows ?? []);

  async function handleAddAccount() {
    setSaving(true);
    try {
      const parsed = accountInputSchema.parse({
        name: name.trim(),
        type,
        openingBalanceMinor: parseTRY(opening.trim() || '0'),
        statementDay:
          type === 'credit_card' && statementDay.trim() ? Number(statementDay) : null,
        dueDay: type === 'credit_card' && dueDay.trim() ? Number(dueDay) : null,
        creditLimitMinor:
          type === 'credit_card' && limit.trim() ? parseTRY(limit.trim()) : null,
      });
      await createAccount(db, parsed);
      setName('');
      setOpening('0');
      setStatementDay('');
      setDueDay('');
      setLimit('');
    } catch (cause) {
      Alert.alert('Hesap eklenemedi', toUserMessage(cause));
    } finally {
      setSaving(false);
    }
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
    const hasTransfer = related.some((entry) => entry.type === 'transfer');
    let message = `"${accountName}" ve ${related.length} işlemi Silinenler'e taşınacak. Oradan geri alabilirsiniz.`;
    if (hasTransfer) message += ' Diğer hesaplarla yapılan transferler de silinir.';

    Alert.alert('Hesabı sil', message, [
      { text: 'Vazgeç', style: 'cancel' },
      {
        text: 'Sil',
        style: 'destructive',
        onPress: () => {
          void trashAccount(db, accountId).catch((cause: unknown) =>
            Alert.alert('Silinemedi', toUserMessage(cause)),
          );
        },
      },
    ]);
  }

  function openAccountMenu(accountId: string, accountName: string) {
    Alert.alert('Hesap seçenekleri', `"${accountName}" hesabı için işlem seçin.`, [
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
        const nextStatementLabel = statement
          ? format(statement.currentStatementDate, 'd MMMM', { locale: tr })
          : null;

        return (
          <View key={account.id} style={styles.account}>
            <Pressable
              style={styles.accountInfo}
              onLongPress={() => openAccountMenu(account.id, account.name)}
              delayLongPress={500}>
              <Text style={styles.accountName}>{account.name}</Text>
              <Text style={styles.accountType}>{TYPE_LABELS[account.type]}</Text>
              <Text style={styles.balance}>Bakiye: {formatTRY(balance)}</Text>
              {statement ? (
                <View style={styles.cardDetails}>
                  <Text>
                    Sonraki ekstre ({nextStatementLabel}): {formatTRY(statement.currentPeriodMinor)}
                  </Text>
                  <Text>Sonraki dönemler: {formatTRY(statement.nextPeriodMinor)}</Text>
                  <Text>Kullanılabilir limit: {formatTRY(statement.availableLimitMinor)}</Text>
                </View>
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
      <TextInput style={styles.input} placeholder="Hesap adı" value={name} onChangeText={setName} />
      <View style={styles.row}>
        {(Object.keys(TYPE_LABELS) as AccountType[]).map((option) => (
          <AppButton
            key={option}
            title={TYPE_LABELS[option]}
            selected={type === option}
            onPress={() => setType(option)}
          />
        ))}
      </View>
      <TextInput
        style={styles.input}
        placeholder="Açılış bakiyesi (ör. 1.250,75)"
        value={opening}
        onChangeText={setOpening}
        keyboardType="decimal-pad"
      />
      {type === 'credit_card' ? (
        <>
          <TextInput
            style={styles.input}
            placeholder="Kesim günü (1-31)"
            value={statementDay}
            onChangeText={setStatementDay}
            keyboardType="number-pad"
          />
          <TextInput
            style={styles.input}
            placeholder="Son ödeme günü (1-31)"
            value={dueDay}
            onChangeText={setDueDay}
            keyboardType="number-pad"
          />
          <TextInput
            style={styles.input}
            placeholder="Limit (TL)"
            value={limit}
            onChangeText={setLimit}
            keyboardType="decimal-pad"
          />
        </>
      ) : null}
      {saving ? (
        <ActivityIndicator />
      ) : (
        <AppButton title="Hesap ekle" primary onPress={() => void handleAddAccount()} />
      )}
      <Text style={styles.hint}>
        Hesabı arşivlemek veya silmek için satırdaki üç nokta simgesine basın; uzun basma da
        çalışır.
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
