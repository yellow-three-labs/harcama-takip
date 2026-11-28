import { Ionicons } from '@expo/vector-icons';
import { isNull } from 'drizzle-orm';
import { useLiveQuery } from 'drizzle-orm/expo-sqlite';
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
  archivedPeopleQuery,
  createAccount,
  peopleQuery,
  unarchiveAccount,
} from '@/src/db/repositories/accounts';
import { transactions as transactionsTable } from '@/src/db/schema';
import {
  openingBalanceForDebt,
  summarizeDebts,
  type DebtRow,
  type DebtSide,
} from '@/src/domain/debts';
import { formatTRY, parseTRY } from '@/src/domain/money';
import { useDatabase } from '@/src/features/bootstrap/DatabaseContext';
import { toUserMessage } from '@/src/lib/errors';

function DebtSatiri({ row, tone, onPress }: {
  row: DebtRow;
  tone: 'income' | 'expense' | 'neutral';
  onPress: () => void;
}) {
  const amount = tone === 'income' ? formatTRY(row.balanceMinor) : formatTRY(-row.balanceMinor);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${row.name}, ${amount}`}
      onPress={onPress}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}>
      <View style={styles.rowInfo}>
        <Text style={styles.name}>{row.name}</Text>
        <Text style={styles.date}>
          {row.lastActivity ? format(row.lastActivity, 'd MMMM yyyy', { locale: tr }) : 'Hareket yok'}
        </Text>
      </View>
      <Text style={[styles.amount, tone === 'income' && styles.income, tone === 'expense' && styles.expense]}>
        {amount}
      </Text>
    </Pressable>
  );
}

/** Borçlar sekmesi ve Özet'ten açılan aynı ekranın gövdesi. */
export default function DebtsScreen() {
  const db = useDatabase();
  const router = useRouter();
  const [name, setName] = useState('');
  const [side, setSide] = useState<DebtSide>('owed_to_me');
  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [showClosed, setShowClosed] = useState(false);
  const [showArchived, setShowArchived] = useState(false);

  const { data: people } = useLiveQuery(peopleQuery(db), [db]);
  const { data: archivedPeople } = useLiveQuery(archivedPeopleQuery(db), [db]);
  const { data: transactionRows } = useLiveQuery(
    db.select().from(transactionsTable).where(isNull(transactionsTable.deletedAt)),
    [db],
  );

  const summary = summarizeDebts(people ?? [], transactionRows ?? []);

  async function handleAddPerson() {
    setSaving(true);
    try {
      const amountMinor = amount.trim() ? Math.abs(parseTRY(amount.trim())) : 0;
      const values = accountInputSchema.parse({
        name: name.trim(),
        type: 'person',
        openingBalanceMinor: openingBalanceForDebt(side, amountMinor),
        note: note.trim() || null,
      });
      await createAccount(db, values);
      setName('');
      setAmount('');
      setNote('');
      setSide('owed_to_me');
      setShowForm(false);
    } catch (cause) {
      Alert.alert('Kişi eklenemedi', toUserMessage(cause));
    } finally {
      setSaving(false);
    }
  }

  async function handleUnarchive(id: string) {
    try {
      await unarchiveAccount(db, id);
    } catch (cause) {
      Alert.alert('Arşivden çıkarılamadı', toUserMessage(cause));
    }
  }

  return (
    <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
      <Text style={styles.heading}>Borçlar</Text>
      <View style={styles.totals}>
        <View style={styles.totalItem}>
          <Text style={styles.totalLabel}>Alacaklarım</Text>
          <Text style={[styles.totalValue, styles.income]}>{formatTRY(summary.receivableMinor)}</Text>
        </View>
        <View style={styles.totalItem}>
          <Text style={styles.totalLabel}>Borçlarım</Text>
          <Text style={[styles.totalValue, styles.expense]}>{formatTRY(summary.payableMinor)}</Text>
        </View>
      </View>

      {!showForm ? (
        <AppButton title="Kişi ekle" primary onPress={() => setShowForm(true)} />
      ) : (
        <View style={styles.form}>
          <TextInput
            style={styles.input}
            placeholder="Kişi adı"
            value={name}
            onChangeText={setName}
          />
          <Text style={styles.label}>Mevcut durum (isteğe bağlı)</Text>
          <View style={styles.actionRow}>
            <AppButton
              title="Bana borçlu"
              selected={side === 'owed_to_me'}
              onPress={() => setSide('owed_to_me')}
            />
            <AppButton
              title="Ben borçluyum"
              selected={side === 'i_owe'}
              onPress={() => setSide('i_owe')}
            />
          </View>
          <TextInput
            style={styles.input}
            placeholder="Tutar (ör. 1.500,00)"
            value={amount}
            onChangeText={setAmount}
            keyboardType="decimal-pad"
          />
          <TextInput
            style={styles.input}
            placeholder="Not (isteğe bağlı)"
            value={note}
            onChangeText={setNote}
          />
          <View style={styles.actionRow}>
            {saving ? (
              <ActivityIndicator />
            ) : (
              <>
                <AppButton title="Kaydet" primary onPress={() => void handleAddPerson()} />
                <AppButton title="Vazgeç" onPress={() => setShowForm(false)} />
              </>
            )}
          </View>
        </View>
      )}

      <Text style={styles.section}>
        Bana borçlu olanlar · {formatTRY(summary.receivableMinor)}
      </Text>
      {summary.receivables.map((row) => (
        <DebtSatiri
          key={row.id}
          row={row}
          tone="income"
          onPress={() => router.push({ pathname: '/debts/[id]', params: { id: row.id } })}
        />
      ))}
      {summary.receivables.length === 0 ? (
        <Text style={styles.empty}>Kimse bana borçlu değil.</Text>
      ) : null}

      <Text style={styles.section}>Borçlu olduklarım · {formatTRY(summary.payableMinor)}</Text>
      {summary.payables.map((row) => (
        <DebtSatiri
          key={row.id}
          row={row}
          tone="expense"
          onPress={() => router.push({ pathname: '/debts/[id]', params: { id: row.id } })}
        />
      ))}
      {summary.payables.length === 0 ? (
        <Text style={styles.empty}>Kimseye borçlu değilim.</Text>
      ) : null}

      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Kapananlar (${summary.closed.length})`}
        onPress={() => setShowClosed((current) => !current)}
        style={styles.foldHeader}>
        <Text style={styles.foldTitle}>Kapananlar ({summary.closed.length})</Text>
        <Ionicons
          name={showClosed ? 'chevron-up-outline' : 'chevron-down-outline'}
          size={20}
          color="#6b7280"
        />
      </Pressable>
      {showClosed
        ? summary.closed.map((row) => (
            <DebtSatiri
              key={row.id}
              row={row}
              tone="neutral"
              onPress={() => router.push({ pathname: '/debts/[id]', params: { id: row.id } })}
            />
          ))
        : null}

      {(archivedPeople ?? []).length > 0 ? (
        <View style={styles.archived}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Arşivlenen kişiler (${archivedPeople!.length})`}
            onPress={() => setShowArchived((current) => !current)}
            style={styles.foldHeader}>
            <Text style={styles.foldTitle}>Arşivlenen kişiler ({archivedPeople!.length})</Text>
            <Ionicons
              name={showArchived ? 'chevron-up-outline' : 'chevron-down-outline'}
              size={20}
              color="#6b7280"
            />
          </Pressable>
          {showArchived
            ? archivedPeople!.map((person) => (
                <View key={person.id} style={styles.row}>
                  <Text style={styles.name}>{person.name}</Text>
                  <AppButton
                    title="Arşivden çıkar"
                    onPress={() => void handleUnarchive(person.id)}
                  />
                </View>
              ))
            : null}
        </View>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: 16, gap: 8, backgroundColor: '#ffffff' },
  heading: { fontSize: 20, fontWeight: '700' },
  totals: { flexDirection: 'row', gap: 10 },
  totalItem: {
    flex: 1,
    padding: 14,
    borderRadius: 10,
    backgroundColor: '#f3f4f6',
    gap: 4,
  },
  totalLabel: { fontSize: 13, color: '#6b7280' },
  totalValue: { fontSize: 17, fontWeight: '700' },
  income: { color: '#15803d' },
  expense: { color: '#b91c1c' },
  form: { padding: 12, borderRadius: 10, backgroundColor: '#f9fafb', gap: 8 },
  input: { borderWidth: 1, borderColor: '#d1d5db', borderRadius: 8, padding: 12, fontSize: 15 },
  label: { fontSize: 13, color: '#6b7280', marginTop: 4 },
  actionRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6 },
  section: { fontSize: 16, fontWeight: '700', marginTop: 14 },
  rowInfo: { flex: 1, gap: 2 },
  name: { fontSize: 15, fontWeight: '600' },
  date: { fontSize: 12, color: '#6b7280' },
  amount: { fontSize: 15, fontWeight: '700' },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#e5e7eb',
  },
  pressed: { opacity: 0.6 },
  empty: { color: '#6b7280', fontStyle: 'italic' },
  foldHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 10,
    marginTop: 8,
    borderTopWidth: 1,
    borderTopColor: '#e5e7eb',
  },
  foldTitle: { fontSize: 15, fontWeight: '700' },
  archived: { marginTop: 8 },
});
