import { DateTimePickerAndroid, type DateTimePickerEvent } from '@react-native-community/datetimepicker';
import { eq } from 'drizzle-orm';
import { useLiveQuery } from 'drizzle-orm/expo-sqlite';
import { format } from 'date-fns';
import { tr } from 'date-fns/locale';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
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
import {
  activeMoneyAccountsQuery,
  convertOpeningDebtToTransfer,
  updateAccount,
} from '@/src/db/repositories/accounts';
import { accounts, type Account } from '@/src/db/schema';
import {
  debtAccountEffectLabels,
  openingBalanceForDebt,
  type DebtSide,
} from '@/src/domain/debts';
import { formatTRY, formatTRYInput, parseTRY, sanitizeAmountInput } from '@/src/domain/money';
import { useDatabase } from '@/src/features/bootstrap/DatabaseContext';
import { toUserMessage } from '@/src/lib/errors';
import { useTheme } from '@/src/theme';

type LoadState =
  | { status: 'loading' }
  | { status: 'ready'; data: Account | null }
  | { status: 'error'; message: string };

function sideOf(openingBalanceMinor: number): DebtSide {
  return openingBalanceMinor < 0 ? 'i_owe' : 'owed_to_me';
}

function KisiDuzenleForm({ db, person }: { db: ReturnType<typeof useDatabase>; person: Account }) {
  const { theme } = useTheme();
  const router = useRouter();
  const [name, setName] = useState(person.name);
  const [note, setNote] = useState(person.note ?? '');
  const [side, setSide] = useState<DebtSide>(sideOf(person.openingBalanceMinor));
  const [amount, setAmount] = useState(
    person.openingBalanceMinor !== 0
      ? sanitizeAmountInput(formatTRYInput(Math.abs(person.openingBalanceMinor)))
      : '',
  );
  const [date, setDate] = useState(person.openingDate ?? new Date());
  const [saving, setSaving] = useState(false);
  const [affect, setAffect] = useState<'keep' | 'affect'>('keep');
  const [accountId, setAccountId] = useState<string | null>(null);

  const { data: accountRows } = useLiveQuery(activeMoneyAccountsQuery(db), [db]);
  const accountList = accountRows ?? [];
  const effectiveAccountId = accountId ?? accountList[0]?.id ?? null;
  const affectedAccount =
    accountList.find((account) => account.id === effectiveAccountId) ?? null;
  const accountsLoaded = accountRows !== undefined;
  const noAccounts = accountsLoaded && accountList.length === 0;

  // Bölüm yalnızca veritabanındaki eski borç sıfırdan farklıysa görünür.
  const registeredOpeningMinor = person.openingBalanceMinor;
  const registeredSide = sideOf(registeredOpeningMinor);
  const registeredAmountMinor = Math.abs(registeredOpeningMinor);
  const effectLabels = debtAccountEffectLabels(registeredSide);
  const togglesAccount = affect === 'affect';

  async function handleSave() {
    if (togglesAccount && effectiveAccountId == null) {
      Alert.alert('Hesap seçilmedi', 'Eski borcun yansıtılacağı hesabı seçin.');
      return;
    }
    setSaving(true);
    try {
      if (togglesAccount) {
        // Eski borcu ve tarihini koru; yalnız ad/not değişsin.
        await updateAccount(db, person.id, {
          name: name.trim(),
          type: 'person',
          openingBalanceMinor: registeredOpeningMinor,
          openingDate: person.openingDate,
          note: note.trim() || null,
        });
        await convertOpeningDebtToTransfer(db, person.id, {
          accountId: effectiveAccountId as string,
          amountMinor: registeredAmountMinor,
          date,
          note: note.trim() || null,
        });
      } else {
        const amountMinor = amount.trim() ? Math.abs(parseTRY(amount.trim())) : 0;
        await updateAccount(db, person.id, {
          name: name.trim(),
          type: 'person',
          openingBalanceMinor: openingBalanceForDebt(side, amountMinor),
          openingDate: amountMinor > 0 ? date : null,
          note: note.trim() || null,
        });
      }
      router.back();
    } catch (cause) {
      Alert.alert('Kişi güncellenemedi', toUserMessage(cause));
    } finally {
      setSaving(false);
    }
  }

  const previewText = affectedAccount
    ? registeredSide === 'owed_to_me'
      ? `${formatTRY(registeredAmountMinor)} ${affectedAccount.name} hesabınızdan düşülecek. Eski borç ${formatTRY(0)} olur, kişinin toplam borcu değişmez.`
      : `${formatTRY(registeredAmountMinor)} ${affectedAccount.name} hesabınıza eklenecek. Eski borç ${formatTRY(0)} olur, kişinin toplam borcu değişmez.`
    : '';

  function handleDateChange(event: DateTimePickerEvent, selected?: Date) {
    if (event.type === 'set' && selected) setDate(selected);
  }

  function selectAffect(next: 'keep' | 'affect') {
    setAffect(next);
    // Yansıtma moduna geçerken formu kayıtlı borçla hizala; moddan çıkınca da
    // kayıtlı değerlerle başlanır.
    if (next === 'affect') {
      setSide(registeredSide);
      setAmount(
        registeredAmountMinor > 0
          ? sanitizeAmountInput(formatTRYInput(registeredAmountMinor))
          : '',
      );
    }
  }

  function openDatePicker() {
    DateTimePickerAndroid.open({ value: date, mode: 'date', onChange: handleDateChange });
  }

  return (
    <View style={styles.form}>
      <TextField label="Ad" placeholder="Kişi adı" value={name} onChangeText={setName} />

      <Text style={[styles.label, { color: theme.colors.textMuted }]}>Eski borç</Text>
      <Text style={[styles.hint, { color: theme.colors.textMuted }]}>Hesaplarınızı etkilemeyen başlangıç borcu.</Text>
      <View style={styles.row}>
        <AppButton
          title="Bana borçlu"
          selected={(togglesAccount ? registeredSide : side) === 'owed_to_me'}
          disabled={togglesAccount}
          onPress={() => setSide('owed_to_me')}
        />
        <AppButton
          title="Ben borçluyum"
          selected={(togglesAccount ? registeredSide : side) === 'i_owe'}
          disabled={togglesAccount}
          onPress={() => setSide('i_owe')}
        />
      </View>
      <TextField
        label="Eski borç tutarı"
        placeholder="0 olabilir"
        value={
          togglesAccount
            ? sanitizeAmountInput(formatTRYInput(registeredAmountMinor))
            : amount
        }
        onChangeText={(value) => setAmount(sanitizeAmountInput(value))}
        disabled={togglesAccount}
        keyboardType="decimal-pad"
      />
      <Text style={[styles.label, { color: theme.colors.textMuted }]}>Eski borç tarihi</Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Eski borç tarihi seç"
        onPress={openDatePicker}
        style={[styles.dateField, { borderColor: theme.colors.border, backgroundColor: theme.colors.surfaceAlt }]}>
        <Text style={[styles.dateText, { color: theme.colors.text }]}>{format(date, 'd MMMM yyyy', { locale: tr })}</Text>
      </Pressable>

      {registeredOpeningMinor !== 0 ? (
        <>
          <Text style={[styles.label, { color: theme.colors.textMuted }]}>Hesabıma etkisi</Text>
          <Text style={[styles.hint, { color: theme.colors.textMuted }]}>
            Eski borç hesaplarınızı etkilemiyor. İsterseniz bir hesaba yansıtın.
          </Text>
          <View style={styles.row}>
            <AppButton
              title={effectLabels.keep}
              selected={!togglesAccount}
              onPress={() => selectAffect('keep')}
            />
            <AppButton
              title={effectLabels.affect}
              selected={togglesAccount}
              disabled={noAccounts}
              onPress={() => selectAffect('affect')}
            />
          </View>

          {togglesAccount ? (
            <>
              <Text style={[styles.label, { color: theme.colors.textMuted }]}>Hangi hesap?</Text>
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
              {noAccounts ? (
                <Text style={[styles.warning, { color: theme.colors.danger }]}>Önce Hesaplar sekmesinden bir hesap ekleyin.</Text>
              ) : null}
              {previewText ? (
                <Text
                  style={[
                    styles.preview,
                    registeredSide === 'owed_to_me'
                      ? { color: theme.colors.expense, backgroundColor: theme.colors.expenseSoft }
                      : { color: theme.colors.income, backgroundColor: theme.colors.incomeSoft },
                  ]}
                >
                  {previewText}
                </Text>
              ) : null}
            </>
          ) : null}
        </>
      ) : null}

      <TextField label="Not" placeholder="İsteğe bağlı" value={note} onChangeText={setNote} />

      {saving ? (
        <ActivityIndicator color={theme.colors.primary} />
      ) : (
        <AppButton
          title="Kaydet"
          primary
          disabled={togglesAccount && effectiveAccountId == null}
          onPress={() => void handleSave()}
        />
      )}
    </View>
  );
}

export default function KisiDuzenleEkrani() {
  const { theme } = useTheme();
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
      <View style={[styles.center, { backgroundColor: theme.colors.background }]}>
        <ActivityIndicator color={theme.colors.primary} />
        <Text style={[styles.message, { color: theme.colors.textMuted }]}>Kişi yükleniyor…</Text>
      </View>
    );
  }

  if (state.status === 'error') {
    return (
      <View style={[styles.center, { backgroundColor: theme.colors.background }]}>
        <Text style={[styles.message, { color: theme.colors.text }]}>{state.message}</Text>
      </View>
    );
  }

  const person = state.data;
  if (!person || person.type !== 'person' || person.deletedAt) {
    return (
      <View style={[styles.center, { backgroundColor: theme.colors.background }]}>
        <Text style={[styles.message, { color: theme.colors.text }]}>Kişi bulunamadı.</Text>
      </View>
    );
  }

  return (
    <KeyboardAwareScrollView
      style={{ flex: 1, backgroundColor: theme.colors.background }}
      contentContainerStyle={[styles.container, { backgroundColor: theme.colors.background }]}
      keyboardShouldPersistTaps="handled">
      <Card>
        <KisiDuzenleForm db={db} person={person} />
      </Card>
    </KeyboardAwareScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: 16 },
  form: { gap: 12 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12, padding: 24 },
  message: { fontSize: 15, textAlign: 'center' },
  label: { fontSize: 13, marginTop: 4 },
  hint: { fontSize: 12 },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  dateField: {
    minHeight: 48,
    paddingHorizontal: 12,
    justifyContent: 'center',
    borderWidth: 1,
    borderRadius: 8,
  },
  dateText: { fontSize: 15 },
  warning: { fontSize: 13, fontWeight: '600' },
  preview: { fontSize: 13, borderRadius: 8, padding: 12 },
});
