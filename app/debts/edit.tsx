import { DateTimePickerAndroid, type DateTimePickerEvent } from '@react-native-community/datetimepicker';
import { eq } from 'drizzle-orm';
import { format } from 'date-fns';
import { tr } from 'date-fns/locale';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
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
import { updateAccount } from '@/src/db/repositories/accounts';
import { accounts, type Account } from '@/src/db/schema';
import { openingBalanceForDebt, type DebtSide } from '@/src/domain/debts';
import { formatTRYInput, parseTRY } from '@/src/domain/money';
import { useDatabase } from '@/src/features/bootstrap/DatabaseContext';
import { toUserMessage } from '@/src/lib/errors';

type LoadState =
  | { status: 'loading' }
  | { status: 'ready'; data: Account | null }
  | { status: 'error'; message: string };

function sideOf(openingBalanceMinor: number): DebtSide {
  return openingBalanceMinor < 0 ? 'i_owe' : 'owed_to_me';
}

function KisiDuzenleForm({ db, person }: { db: ReturnType<typeof useDatabase>; person: Account }) {
  const router = useRouter();
  const [name, setName] = useState(person.name);
  const [note, setNote] = useState(person.note ?? '');
  const [side, setSide] = useState<DebtSide>(sideOf(person.openingBalanceMinor));
  const [amount, setAmount] = useState(
    person.openingBalanceMinor !== 0
      ? formatTRYInput(Math.abs(person.openingBalanceMinor))
      : '',
  );
  const [date, setDate] = useState(person.openingDate ?? new Date());
  const [saving, setSaving] = useState(false);

  function handleDateChange(event: DateTimePickerEvent, selected?: Date) {
    if (event.type === 'set' && selected) setDate(selected);
  }

  function openDatePicker() {
    DateTimePickerAndroid.open({ value: date, mode: 'date', onChange: handleDateChange });
  }

  async function handleSave() {
    setSaving(true);
    try {
      const amountMinor = amount.trim() ? Math.abs(parseTRY(amount.trim())) : 0;
      await updateAccount(db, person.id, {
        name: name.trim(),
        type: 'person',
        openingBalanceMinor: openingBalanceForDebt(side, amountMinor),
        openingDate: amountMinor > 0 ? date : null,
        note: note.trim() || null,
      });
      router.back();
    } catch (cause) {
      Alert.alert('Kişi güncellenemedi', toUserMessage(cause));
    } finally {
      setSaving(false);
    }
  }

  return (
    <View style={styles.form}>
      <Text style={styles.label}>Ad</Text>
      <TextInput style={styles.input} placeholder="Kişi adı" value={name} onChangeText={setName} />

      <Text style={styles.label}>Eski borç</Text>
      <Text style={styles.hint}>Hesaplarınızı etkilemeyen başlangıç borcu.</Text>
      <View style={styles.row}>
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
        placeholder="Tutar (0 olabilir)"
        value={amount}
        onChangeText={setAmount}
        keyboardType="decimal-pad"
      />
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Eski borç tarihi seç"
        onPress={openDatePicker}
        style={styles.dateField}>
        <Text style={styles.dateText}>{format(date, 'd MMMM yyyy', { locale: tr })}</Text>
      </Pressable>

      <Text style={styles.label}>Not</Text>
      <TextInput
        style={styles.input}
        placeholder="İsteğe bağlı"
        value={note}
        onChangeText={setNote}
      />

      {saving ? (
        <ActivityIndicator />
      ) : (
        <AppButton title="Kaydet" primary onPress={() => void handleSave()} />
      )}
    </View>
  );
}

export default function KisiDuzenleEkrani() {
  const { personId } = useLocalSearchParams<{ personId: string }>();
  const db = useDatabase();
  const [state, setState] = useState<LoadState>({ status: 'loading' });

  useEffect(() => {
    let active = true;
    setState({ status: 'loading' });
    void db
      .select()
      .from(accounts)
      .where(eq(accounts.id, personId))
      .then((rows) => {
        if (active) setState({ status: 'ready', data: rows[0] ?? null });
      })
      .catch((cause: unknown) => {
        if (active) setState({ status: 'error', message: toUserMessage(cause) });
      });
    return () => {
      active = false;
    };
  }, [db, personId]);

  if (state.status === 'loading') {
    return (
      <View style={styles.center}>
        <ActivityIndicator />
        <Text style={styles.message}>Kişi yükleniyor…</Text>
      </View>
    );
  }

  if (state.status === 'error') {
    return (
      <View style={styles.center}>
        <Text style={styles.message}>{state.message}</Text>
      </View>
    );
  }

  const person = state.data;
  if (!person || person.type !== 'person' || person.deletedAt) {
    return (
      <View style={styles.center}>
        <Text style={styles.message}>Kişi bulunamadı.</Text>
      </View>
    );
  }

  return (
    <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
      <KisiDuzenleForm db={db} person={person} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: 16, backgroundColor: '#ffffff' },
  form: { gap: 8 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12, padding: 24 },
  message: { fontSize: 15, textAlign: 'center', color: '#4b5563' },
  label: { fontSize: 13, color: '#6b7280', marginTop: 4 },
  hint: { fontSize: 12, color: '#6b7280' },
  input: { borderWidth: 1, borderColor: '#d1d5db', borderRadius: 8, padding: 12, fontSize: 15 },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  dateField: {
    minHeight: 48,
    paddingHorizontal: 12,
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#d1d5db',
    borderRadius: 8,
  },
  dateText: { fontSize: 15, color: '#1f2937' },
});
