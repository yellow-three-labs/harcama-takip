import { useLiveQuery } from 'drizzle-orm/expo-sqlite';
import { and, eq, isNull } from 'drizzle-orm';
import { format } from 'date-fns';
import { tr } from 'date-fns/locale';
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
import { accountInputSchema, archiveAccount, createAccount, softDeleteAccount } from '@/src/db/repositories/accounts';
import {
  accounts as accountsTable,
  transactions as transactionsTable,
} from '@/src/db/schema';
import { computeBalance } from '@/src/domain/balance';
import { formatTRY, parseTRY } from '@/src/domain/money';
import { useCardStatements } from '@/src/features/cards/useCardStatements';
import { useDatabase } from '@/src/features/bootstrap/DatabaseContext';
import { toUserMessage } from '@/src/lib/errors';

const TYPE_LABELS = {
  cash: 'Nakit',
  bank: 'Banka',
  credit_card: 'Kredi kartı',
} as const;

type AccountType = keyof typeof TYPE_LABELS;

export default function HesaplarEkrani() {
  const db = useDatabase();
  const [name, setName] = useState('');
  const [type, setType] = useState<AccountType>('bank');
  const [opening, setOpening] = useState('0');
  const [statementDay, setStatementDay] = useState('');
  const [dueDay, setDueDay] = useState('');
  const [limit, setLimit] = useState('');
  const [saving, setSaving] = useState(false);

  const { data: accountRows } = useLiveQuery(
    db
      .select()
      .from(accountsTable)
      .where(and(isNull(accountsTable.deletedAt), eq(accountsTable.archived, false))),
    [db],
  );
  const { data: transactionRows } = useLiveQuery(
    db.select().from(transactionsTable).where(isNull(transactionsTable.deletedAt)),
    [db],
  );
  const entries = transactionRows ?? [];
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

  function handleLongPress(accountId: string, accountName: string) {
    const hasTransactions = entries.some(
      (entry) => entry.accountId === accountId || entry.toAccountId === accountId,
    );
    if (hasTransactions) {
      Alert.alert(
        'Hesabı arşivle',
        `"${accountName}" hesabının işlemleri var. Silmek yerine arşivlenecek.`,
        [
          { text: 'Vazgeç', style: 'cancel' },
          {
            text: 'Arşivle',
            onPress: () => {
              void archiveAccount(db, accountId).catch((cause: unknown) =>
                Alert.alert('Arşivlenemedi', toUserMessage(cause)),
              );
            },
          },
        ],
      );
      return;
    }
    Alert.alert('Hesabı sil', `"${accountName}" hesabını silmek istiyor musunuz?`, [
      { text: 'Vazgeç', style: 'cancel' },
      {
        text: 'Sil',
        style: 'destructive',
        onPress: () => {
          void softDeleteAccount(db, accountId).catch((cause: unknown) =>
            Alert.alert('Silinemedi', toUserMessage(cause)),
          );
        },
      },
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
          <Pressable
            key={account.id}
            onLongPress={() => handleLongPress(account.id, account.name)}
            delayLongPress={500}
            style={styles.account}>
            <Text style={styles.accountName}>{account.name}</Text>
            <Text style={styles.accountType}>{TYPE_LABELS[account.type]}</Text>
            <Text style={styles.balance}>Bakiye: {formatTRY(balance)}</Text>
            {statement ? (
              <View style={styles.cardDetails}>
                <Text>Bu dönem borç: {formatTRY(statement.currentPeriodMinor)}</Text>
                <Text>Gelecek dönem: {formatTRY(statement.nextPeriodMinor)}</Text>
                <Text>
                  Kullanılabilir limit: {formatTRY(statement.availableLimitMinor)} · Kesim:{' '}
                  {format(statement.currentStatementDate, 'd MMMM', { locale: tr })}
                </Text>
              </View>
            ) : null}
          </Pressable>
        );
      })}
      {(accountRows ?? []).length === 0 ? (
        <Text style={styles.empty}>Henüz hesap yok. İlk hesabınızı ekleyin.</Text>
      ) : null}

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
      <Text style={styles.hint}>Hesabı silmek veya arşivlemek için listedeki hesaba uzun basın.</Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: 16, gap: 8, backgroundColor: '#ffffff' },
  heading: { fontSize: 18, fontWeight: '700', marginTop: 12 },
  account: { paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: '#e5e7eb', gap: 2 },
  accountName: { fontSize: 15, fontWeight: '600' },
  accountType: { fontSize: 12, color: '#6b7280' },
  balance: { fontSize: 14 },
  cardDetails: { paddingVertical: 4, gap: 2 },
  empty: { color: '#6b7280', fontStyle: 'italic' },
  input: { borderWidth: 1, borderColor: '#d1d5db', borderRadius: 8, padding: 12, fontSize: 15 },
  row: { flexDirection: 'row', gap: 6, flexWrap: 'wrap' },
  hint: { fontSize: 12, color: '#6b7280' },
});
