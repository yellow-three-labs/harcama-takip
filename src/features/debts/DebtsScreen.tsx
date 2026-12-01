import { Ionicons } from '@expo/vector-icons';
import { DateTimePickerAndroid, type DateTimePickerEvent } from '@react-native-community/datetimepicker';
import { isNull } from 'drizzle-orm';
import { useLiveQuery } from 'drizzle-orm/expo-sqlite';
import { format } from 'date-fns';
import { tr } from 'date-fns/locale';
import { useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import AppButton from '@/src/components/AppButton';
import { Card } from '@/src/components/Card';
import { ListRow } from '@/src/components/ListRow';
import { MoneyText } from '@/src/components/MoneyText';
import { TextField } from '@/src/components/TextField';
import {
  activeMoneyAccountsQuery,
  archivedPeopleQuery,
  createPersonWithDebt,
  peopleQuery,
  unarchiveAccount,
  type PersonDebtMode,
} from '@/src/db/repositories/accounts';
import { transactions as transactionsTable } from '@/src/db/schema';
import {
  debtAccountEffectLabels,
  summarizeDebts,
  type DebtRow,
  type DebtSide,
} from '@/src/domain/debts';
import { formatTRY, parseTRY } from '@/src/domain/money';
import { useDatabase } from '@/src/features/bootstrap/DatabaseContext';
import { toUserMessage } from '@/src/lib/errors';
import { useTheme } from '@/src/theme';

function DebtSatiri({ row, tone, onPress, last = false }: {
  row: DebtRow;
  tone: 'income' | 'expense' | 'neutral';
  onPress: () => void;
  last?: boolean;
}) {
  const { theme } = useTheme();
  const amount = tone === 'income' ? formatTRY(row.balanceMinor) : formatTRY(-row.balanceMinor);

  return (
    <ListRow
      title={row.name}
      subtitle={row.lastActivity ? `Son: ${format(row.lastActivity, 'd MMMM yyyy', { locale: tr })}` : 'Tarih yok'}
      value={<MoneyText amountMinor={tone === 'income' ? row.balanceMinor : -row.balanceMinor} tone={tone === 'neutral' ? 'neutral' : tone} size="md" />}
      onPress={onPress}
      last={last}
    />
  );
}

/** Borçlar sekmesi ve Özet'ten açılan aynı ekranın gövdesi. */
export default function DebtsScreen() {
  const { theme } = useTheme();
  const db = useDatabase();
  const router = useRouter();
  const [name, setName] = useState('');
  const [side, setSide] = useState<DebtSide>('owed_to_me');
  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');
  const [date, setDate] = useState(new Date());
  const [mode, setMode] = useState<PersonDebtMode>('opening');
  const [accountId, setAccountId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [showClosed, setShowClosed] = useState(false);
  const [showArchived, setShowArchived] = useState(false);

  const { data: people } = useLiveQuery(peopleQuery(db), [db]);
  const { data: archivedPeople } = useLiveQuery(archivedPeopleQuery(db), [db]);
  const { data: moneyAccounts } = useLiveQuery(activeMoneyAccountsQuery(db), [db]);
  const { data: transactionRows } = useLiveQuery(
    db.select().from(transactionsTable).where(isNull(transactionsTable.deletedAt)),
    [db],
  );

  const summary = summarizeDebts(people ?? [], transactionRows ?? []);
  const accountList = moneyAccounts ?? [];
  const effectiveAccountId = accountId ?? accountList[0]?.id ?? null;
  const effectiveAccountName =
    accountList.find((account) => account.id === effectiveAccountId)?.name ?? null;
  const effectLabels = debtAccountEffectLabels(side);
  const parsedAmountMinor = useMemo(() => {
    try {
      return amount.trim() ? Math.abs(parseTRY(amount.trim())) : 0;
    } catch {
      return 0;
    }
  }, [amount]);
  const hasAmount = parsedAmountMinor > 0;
  const effectiveMode: PersonDebtMode = hasAmount ? mode : 'opening';

  function handleDateChange(event: DateTimePickerEvent, selected?: Date) {
    if (event.type === 'set' && selected) setDate(selected);
  }

  function openDatePicker() {
    DateTimePickerAndroid.open({ value: date, mode: 'date', onChange: handleDateChange });
  }

  async function handleAddPerson() {
    setSaving(true);
    try {
      const amountMinor = amount.trim() ? Math.abs(parseTRY(amount.trim())) : 0;
      await createPersonWithDebt(db, {
        name: name.trim(),
        note: note.trim() || null,
        side,
        amountMinor,
        date,
        mode: amountMinor > 0 ? mode : 'opening',
        accountId: effectiveAccountId,
      });
      setName('');
      setAmount('');
      setNote('');
      setSide('owed_to_me');
      setDate(new Date());
      setMode('opening');
      setAccountId(null);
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
    <ScrollView contentContainerStyle={[styles.container, { backgroundColor: theme.colors.background }]} keyboardShouldPersistTaps="handled">
      <Text style={[styles.heading, { color: theme.colors.text }]}>Borçlar</Text>
      
      {/* Toplam kutuları - Özet'teki gibi */}
      <View style={styles.totals}>
        <View style={[styles.totalItem, { backgroundColor: theme.colors.incomeSoft, borderWidth: 1, borderColor: theme.colors.income }]}>
          <Text style={[styles.totalLabel, { color: theme.colors.income }]}>Alacaklarım</Text>
          <MoneyText amountMinor={summary.receivableMinor} tone="income" size="lg" />
        </View>
        <View style={[styles.totalItem, { backgroundColor: theme.colors.expenseSoft, borderWidth: 1, borderColor: theme.colors.expense }]}>
          <Text style={[styles.totalLabel, { color: theme.colors.expense }]}>Borçlarım</Text>
          <MoneyText amountMinor={summary.payableMinor} tone="expense" size="lg" />
        </View>
      </View>

      {!showForm ? (
        <AppButton title="Kişi ekle" primary onPress={() => setShowForm(true)} />
      ) : (
        <Card style={styles.formCard}>
          <TextField
            label="Kişi adı"
            placeholder="Kişi adı"
            value={name}
            onChangeText={setName}
          />
          <Text style={[styles.label, { color: theme.colors.textMuted }]}>Mevcut durum (isteğe bağlı)</Text>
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
          <TextField
            label="Tutar"
            placeholder="Örn. 1.500,00"
            value={amount}
            onChangeText={setAmount}
            keyboardType="decimal-pad"
          />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Borç tarihi seç"
            onPress={openDatePicker}
            style={[styles.dateField, { borderColor: theme.colors.border, backgroundColor: theme.colors.surfaceAlt }]}>
            <Text style={[styles.dateText, { color: theme.colors.text }]}>{format(date, 'd MMMM yyyy', { locale: tr })}</Text>
          </Pressable>
          {hasAmount ? (
            <>
              <Text style={[styles.label, { color: theme.colors.textMuted }]}>Hesabıma etkisi</Text>
              <View style={styles.actionRow}>
                <AppButton
                  title={effectLabels.affect}
                  selected={mode === 'now'}
                  onPress={() => setMode('now')}
                />
                <AppButton
                  title={effectLabels.keep}
                  selected={mode === 'opening'}
                  onPress={() => setMode('opening')}
                />
              </View>
              {mode === 'opening' ? (
                <Text style={[styles.hint, { color: theme.colors.textMuted }]}>
                  Eski bir borç olarak kaydedilir; hesaplarınız değişmez.
                </Text>
              ) : (
                <>
                  <Text style={[styles.label, { color: theme.colors.textMuted }]}>Hangi hesap?</Text>
                  <View style={styles.actionRow}>
                    {accountList.map((account) => (
                      <AppButton
                        key={account.id}
                        title={account.name}
                        selected={effectiveAccountId === account.id}
                        onPress={() => setAccountId(account.id)}
                      />
                    ))}
                  </View>
                  {accountList.length === 0 ? (
                    <Text style={[styles.warning, { color: theme.colors.danger }]}>
                      Önce Hesaplar sekmesinden bir hesap ekleyin; hesap olmadan kaydedilemez.
                    </Text>
                  ) : effectiveAccountName ? (
                    <Text
                      style={[
                        styles.preview,
                        side === 'owed_to_me'
                          ? { color: theme.colors.expense }
                          : { color: theme.colors.income },
                      ]}>
                      {side === 'owed_to_me'
                        ? `${formatTRY(parsedAmountMinor)} ${effectiveAccountName} hesabınızdan düşülecek.`
                        : `${formatTRY(parsedAmountMinor)} ${effectiveAccountName} hesabınıza eklenecek.`}
                    </Text>
                  ) : null}
                </>
              )}
            </>
          ) : null}
          <TextField
            label="Not"
            placeholder="İsteğe bağlı"
            value={note}
            onChangeText={setNote}
          />
          <View style={styles.actionRow}>
            {saving ? (
              <ActivityIndicator color={theme.colors.primary} />
            ) : (
              <>
                <AppButton
                  title="Kaydet"
                  primary
                  disabled={effectiveMode === 'now' && effectiveAccountId == null}
                  onPress={() => void handleAddPerson()}
                />
                <AppButton title="Vazgeç" onPress={() => setShowForm(false)} />
              </>
            )}
          </View>
        </Card>
      )}

      <Text style={[styles.section, { color: theme.colors.text }]}>
        Bana borçlu olanlar · {formatTRY(summary.receivableMinor)}
      </Text>
      <Card>
        {summary.receivables.map((row, index) => (
          <DebtSatiri
            key={row.id}
            row={row}
            tone="income"
            onPress={() => router.push({ pathname: '/debts/[id]', params: { id: row.id } })}
            last={index === summary.receivables.length - 1}
          />
        ))}
        {summary.receivables.length === 0 ? (
          <Text style={[styles.empty, { color: theme.colors.textMuted }]}>Kimse bana borçlu değil.</Text>
        ) : null}
      </Card>

      <Text style={[styles.section, { color: theme.colors.text }]}>Borçlu olduklarım · {formatTRY(summary.payableMinor)}</Text>
      <Card>
        {summary.payables.map((row, index) => (
          <DebtSatiri
            key={row.id}
            row={row}
            tone="expense"
            onPress={() => router.push({ pathname: '/debts/[id]', params: { id: row.id } })}
            last={index === summary.payables.length - 1}
          />
        ))}
        {summary.payables.length === 0 ? (
          <Text style={[styles.empty, { color: theme.colors.textMuted }]}>Kimseye borçlu değilim.</Text>
        ) : null}
      </Card>

      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Kapananlar (${summary.closed.length})`}
        onPress={() => setShowClosed((current) => !current)}
        style={[styles.foldHeader, { borderTopColor: theme.colors.border }]}>
        <Text style={[styles.foldTitle, { color: theme.colors.text }]}>Kapananlar ({summary.closed.length})</Text>
        <Ionicons
          name={showClosed ? 'chevron-up-outline' : 'chevron-down-outline'}
          size={20}
          color={theme.colors.textMuted}
        />
      </Pressable>
      {showClosed ? (
        <Card>
          {summary.closed.map((row, index) => (
            <DebtSatiri
              key={row.id}
              row={row}
              tone="neutral"
              onPress={() => router.push({ pathname: '/debts/[id]', params: { id: row.id } })}
              last={index === summary.closed.length - 1}
            />
          ))}
        </Card>
      ) : null}

      {(archivedPeople ?? []).length > 0 ? (
        <Card style={styles.archivedCard}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Arşivlenen kişiler (${archivedPeople!.length})`}
            onPress={() => setShowArchived((current) => !current)}
            style={styles.foldHeader}>
            <Text style={[styles.foldTitle, { color: theme.colors.text }]}>Arşivlenen kişiler ({archivedPeople!.length})</Text>
            <Ionicons
              name={showArchived ? 'chevron-up-outline' : 'chevron-down-outline'}
              size={20}
              color={theme.colors.textMuted}
            />
          </Pressable>
          {showArchived ? (
            <>
              {archivedPeople!.map((person, index) => (
                <ListRow
                  key={person.id}
                  title={person.name}
                  value={<AppButton title="Arşivden çıkar" onPress={() => void handleUnarchive(person.id)} />}
                  last={index === archivedPeople!.length - 1}
                />
              ))}
            </>
          ) : null}
        </Card>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: 16, gap: 16 },
  heading: { fontSize: 20, fontWeight: '700' },
  totals: { flexDirection: 'row', gap: 10 },
  totalItem: {
    flex: 1,
    padding: 14,
    borderRadius: 10,
    gap: 4,
  },
  totalLabel: { fontSize: 13, fontWeight: '600' },
  formCard: { padding: 16 },
  label: { fontSize: 13, marginTop: 4 },
  hint: { fontSize: 12 },
  preview: { fontSize: 13, fontWeight: '600' },
  warning: { fontSize: 12, fontWeight: '600' },
  dateField: {
    minHeight: 48,
    paddingHorizontal: 12,
    justifyContent: 'center',
    borderWidth: 1,
    borderRadius: 8,
  },
  dateText: { fontSize: 15 },
  actionRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6 },
  section: { fontSize: 16, fontWeight: '700', marginTop: 8 },
  empty: { fontStyle: 'italic', paddingVertical: 12 },
  foldHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 10,
    marginTop: 8,
    borderTopWidth: 1,
  },
  foldTitle: { fontSize: 15, fontWeight: '700' },
  archivedCard: { marginTop: 8 },
});