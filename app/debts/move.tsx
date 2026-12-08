import { DateTimePickerAndroid, type DateTimePickerEvent } from '@react-native-community/datetimepicker';
import { and, eq, isNull } from 'drizzle-orm';
import { useLiveQuery } from 'drizzle-orm/expo-sqlite';
import { format } from 'date-fns';
import { tr } from 'date-fns/locale';
import { useLocalSearchParams, useNavigation, useRouter } from 'expo-router';
import { useLayoutEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import AppButton from '@/src/components/AppButton';
import { Card } from '@/src/components/Card';
import KeyboardAwareScrollView from '@/src/components/KeyboardAwareScrollView';
import { TextField } from '@/src/components/TextField';
import { activeMoneyAccountsQuery } from '@/src/db/repositories/accounts';
import { createTransaction } from '@/src/db/repositories/transactions';
import { accounts as accountsTable, transactions as transactionsTable } from '@/src/db/schema';
import { computeBalance } from '@/src/domain/balance';
import {
  debtMoveDirection,
  debtMoveLabels,
  debtOverpaymentMinor,
  isDebtMoveKind,
  type DebtMoveKind,
} from '@/src/domain/debts';
import { formatTRY, parseTRY, sanitizeAmountInput } from '@/src/domain/money';
import { useDatabase } from '@/src/features/bootstrap/DatabaseContext';
import { toUserMessage } from '@/src/lib/errors';
import { useTheme } from '@/src/theme';

export default function BorcHareketiEkrani() {
  const { theme } = useTheme();
  const { personId, kind } = useLocalSearchParams<{ personId: string; kind: string }>();
  const moveKind: DebtMoveKind = isDebtMoveKind(kind) ? kind : 'lend';
  const router = useRouter();
  const navigation = useNavigation();
  const db = useDatabase();

  const [amountText, setAmountText] = useState('');
  const [accountId, setAccountId] = useState<string | null>(null);
  const [date, setDate] = useState(new Date());
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);

  const { data: people } = useLiveQuery(
    db.select().from(accountsTable).where(and(eq(accountsTable.id, personId), eq(accountsTable.type, 'person'), isNull(accountsTable.deletedAt))),
    [db, personId],
  );
  const { data: accounts } = useLiveQuery(activeMoneyAccountsQuery(db), [db]);
  const { data: transactionRows } = useLiveQuery(
    db.select().from(transactionsTable).where(isNull(transactionsTable.deletedAt)),
    [db],
  );

  const person = people?.[0];
  const accountList = accounts ?? [];
  const effectiveAccountId = accountId ?? accountList[0]?.id ?? null;
  const amountMinor = (() => {
    try {
      return amountText.trim() ? Math.abs(parseTRY(amountText.trim())) : null;
    } catch {
      return null;
    }
  })();
  const balance = person
    ? computeBalance(person.openingBalanceMinor, transactionRows ?? [], person.id)
    : 0;
  const overpaymentMinor =
    amountMinor != null ? debtOverpaymentMinor(balance, moveKind, amountMinor) : 0;

  useLayoutEffect(() => {
    navigation.setOptions({
      title: person ? `${debtMoveLabels[moveKind]} · ${person.name}` : debtMoveLabels[moveKind],
    });
  }, [navigation, moveKind, person]);

  function handleDateChange(event: DateTimePickerEvent, selected?: Date) {
    if (event.type === 'set' && selected) setDate(selected);
  }

  function openDatePicker() {
    DateTimePickerAndroid.open({ value: date, mode: 'date', onChange: handleDateChange });
  }

  async function save() {
    if (!person || !effectiveAccountId || amountMinor == null || amountMinor <= 0) return;
    setSaving(true);
    try {
      const toPerson = debtMoveDirection[moveKind] === 'to_person';
      await createTransaction(db, {
        type: 'transfer',
        accountId: toPerson ? effectiveAccountId : person.id,
        toAccountId: toPerson ? person.id : effectiveAccountId,
        amountMinor,
        note: note.trim() || null,
        debtKind: moveKind,
        date,
      });
      router.back();
    } catch (cause) {
      Alert.alert('Hareket kaydedilemedi', toUserMessage(cause));
    } finally {
      setSaving(false);
    }
  }

  function handleSave() {
    if (overpaymentMinor > 0) {
      Alert.alert(
        'Fazla ödeme',
        'Ödeme borçtan fazla; fark ters yönde borç olarak kalacak.',
        [
          { text: 'Vazgeç', style: 'cancel' },
          { text: 'Yine de kaydet', onPress: () => void save() },
        ],
      );
      return;
    }
    void save();
  }

  const canSave = !saving && person != null && effectiveAccountId != null && amountMinor != null && amountMinor > 0;

  return (
    <KeyboardAwareScrollView
      style={{ flex: 1, backgroundColor: theme.colors.background }}
      contentContainerStyle={[styles.container, { backgroundColor: theme.colors.background }]}
      keyboardShouldPersistTaps="handled">
      <Card>
        <Text style={[styles.heading, { color: theme.colors.text }]}>{debtMoveLabels[moveKind]}</Text>
        {person ? (
          <Text style={[styles.balance, { color: theme.colors.text }]}>
            Güncel durum: {balance > 0 ? `${person.name} size ${formatTRY(balance)} borçlu` : balance < 0 ? `${person.name}'e ${formatTRY(-balance)} borçlusunuz` : 'Hesaplaşıldı'}
          </Text>
        ) : (
          <Text style={[styles.hint, { color: theme.colors.textMuted }]}>Kişi bulunamadı.</Text>
        )}

        <TextField
          label="Tutar"
          placeholder="Örn. 1500,00"
          value={amountText}
          onChangeText={(value) => setAmountText(sanitizeAmountInput(value))}
          keyboardType="decimal-pad"
        />

        <Text style={[styles.heading, { color: theme.colors.text }]}>Benim hesabım</Text>
        <View style={styles.row}>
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
          <Text style={[styles.hint, { color: theme.colors.textMuted }]}>Önce Hesaplar sekmesinden bir hesap ekleyin.</Text>
        ) : null}

        <Text style={[styles.heading, { color: theme.colors.text }]}>Tarih</Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Tarih seç"
          onPress={openDatePicker}
          style={[styles.dateField, { borderColor: theme.colors.border, backgroundColor: theme.colors.surfaceAlt }]}>
          <Text style={[styles.dateText, { color: theme.colors.text }]}>{format(date, 'd MMMM yyyy', { locale: tr })}</Text>
        </Pressable>

        <TextField
          label="Not"
          placeholder="İsteğe bağlı"
          value={note}
          onChangeText={setNote}
        />

        {overpaymentMinor > 0 ? (
          <Text style={[styles.warning, { color: theme.colors.danger }]}>
            Ödeme borçtan fazla; fark ters yönde borç olarak kalacak. ({formatTRY(overpaymentMinor)})
          </Text>
        ) : null}

        {saving ? (
          <ActivityIndicator color={theme.colors.primary} />
        ) : (
          <AppButton title="Kaydet" primary disabled={!canSave} onPress={handleSave} />
        )}
      </Card>
    </KeyboardAwareScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: 16, gap: 8 },
  heading: { fontSize: 16, fontWeight: '700', marginTop: 10 },
  balance: { fontSize: 14 },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  hint: { fontSize: 12 },
  dateField: {
    minHeight: 48,
    paddingHorizontal: 12,
    justifyContent: 'center',
    borderWidth: 1,
    borderRadius: 8,
  },
  dateText: { fontSize: 15 },
  warning: { fontSize: 13, fontWeight: '600' },
});
