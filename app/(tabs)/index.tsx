import { useLiveQuery } from 'drizzle-orm/expo-sqlite';
import { asc, isNull } from 'drizzle-orm';
import { format } from 'date-fns';
import { tr } from 'date-fns/locale';
import { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import { computeBalance } from '@/src/domain/balance';
import { formatTRY, parseTRY } from '@/src/domain/money';
import { monthlyTotals } from '@/src/domain/reports';
import type { BalanceEntry, LedgerEntry } from '@/src/domain/types';
import { accounts, transactions } from '@/src/db/schema';
import { createAccount } from '@/src/db/repositories/accounts';
import { useDatabase } from '@/src/features/bootstrap/DatabaseContext';
import AppButton from '@/src/components/AppButton';
import { toUserMessage } from '@/src/lib/errors';

const TYPE_LABELS = {
  cash: 'Nakit',
  bank: 'Banka',
  credit_card: 'Kredi kartı',
} as const;

type AccountType = keyof typeof TYPE_LABELS;

export default function OzetEkrani() {
  const db = useDatabase();
  const [name, setName] = useState('');
  const [type, setType] = useState<AccountType>('bank');
  const [opening, setOpening] = useState('0');
  const [saving, setSaving] = useState(false);

  const { data: accountRows } = useLiveQuery(
    db.select().from(accounts).where(isNull(accounts.deletedAt)).orderBy(asc(accounts.createdAt)),
    [db],
  );
  const { data: transactionRows } = useLiveQuery(
    db.select().from(transactions).where(isNull(transactions.deletedAt)),
    [db],
  );

  const entries: LedgerEntry[] = transactionRows ?? [];
  const balanceEntries: BalanceEntry[] = entries;
  const totals = monthlyTotals(entries, format(new Date(), 'yyyy-MM'));

  async function handleAddAccount() {
    setSaving(true);
    try {
      await createAccount(db, {
        name: name.trim(),
        type,
        openingBalanceMinor: parseTRY(opening.trim() || '0'),
      });
      setName('');
      setOpening('0');
    } catch (cause) {
      Alert.alert('Hesap eklenemedi', toUserMessage(cause));
    } finally {
      setSaving(false);
    }
  }

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Text style={styles.heading}>Bu ay</Text>
      <Text style={styles.subheading}>{format(new Date(), 'MMMM yyyy', { locale: tr })}</Text>
      <View style={styles.summary}>
        <View style={styles.summaryItem}>
          <Text style={styles.summaryLabel}>Gelir</Text>
          <Text style={[styles.summaryValue, styles.income]}>{formatTRY(totals.incomeMinor)}</Text>
        </View>
        <View style={styles.summaryItem}>
          <Text style={styles.summaryLabel}>Gider</Text>
          <Text style={[styles.summaryValue, styles.expense]}>{formatTRY(totals.expenseMinor)}</Text>
        </View>
      </View>

      <Text style={styles.heading}>Hesaplar</Text>
      {(accountRows ?? []).map((account) => (
        <View key={account.id} style={styles.account}>
          <View>
            <Text style={styles.accountName}>{account.name}</Text>
            <Text style={styles.accountType}>{TYPE_LABELS[account.type]}</Text>
          </View>
          <Text style={styles.balance}>
            {formatTRY(computeBalance(account.openingBalanceMinor, balanceEntries, account.id))}
          </Text>
        </View>
      ))}
      {(accountRows ?? []).length === 0 ? (
        <Text style={styles.empty}>Henüz hesap yok. İlk hesabınızı ekleyin.</Text>
      ) : null}

      <Text style={styles.heading}>Hesap ekle</Text>
      <TextInput
        style={styles.input}
        placeholder="Hesap adı (ör. Ana banka)"
        value={name}
        onChangeText={setName}
      />
      <View style={styles.typeRow}>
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
        keyboardType="numeric"
      />
      {saving ? (
        <ActivityIndicator />
      ) : (
        <AppButton
          title="Hesap ekle"
          primary
          onPress={() => void handleAddAccount()}
        />
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: 16, gap: 10, backgroundColor: '#ffffff' },
  heading: { fontSize: 18, fontWeight: '700', marginTop: 12 },
  subheading: { fontSize: 13, color: '#6b7280', marginTop: -8 },
  summary: { flexDirection: 'row', gap: 12 },
  summaryItem: {
    flex: 1,
    padding: 14,
    borderRadius: 10,
    backgroundColor: '#f3f4f6',
    gap: 4,
  },
  summaryLabel: { fontSize: 13, color: '#6b7280' },
  summaryValue: { fontSize: 17, fontWeight: '600' },
  income: { color: '#15803d' },
  expense: { color: '#b91c1c' },
  account: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#e5e7eb',
  },
  accountName: { fontSize: 15, fontWeight: '600' },
  accountType: { fontSize: 12, color: '#6b7280' },
  balance: { fontSize: 15, fontWeight: '600' },
  empty: { color: '#6b7280', fontStyle: 'italic' },
  input: {
    borderWidth: 1,
    borderColor: '#d1d5db',
    borderRadius: 8,
    padding: 12,
    fontSize: 15,
  },
  typeRow: { flexDirection: 'row', gap: 6, flexWrap: 'wrap' },
});
