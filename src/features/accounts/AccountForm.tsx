import { useState } from 'react';
import { ActivityIndicator, Alert, StyleSheet, TextInput, View } from 'react-native';

import AppButton from '@/src/components/AppButton';
import { accountInputSchema, type AccountInput } from '@/src/db/repositories/accounts';
import { formatTRYInput, parseTRY } from '@/src/domain/money';
import { toUserMessage } from '@/src/lib/errors';

const TYPE_LABELS = {
  cash: 'Nakit',
  bank: 'Banka',
  credit_card: 'Kredi kartı',
  person: 'Kişi',
} as const;

type AccountType = Exclude<keyof typeof TYPE_LABELS, 'person'>;

const ACCOUNT_FORM_TYPES: AccountType[] = ['cash', 'bank', 'credit_card'];

export type AccountFormInitial = {
  name: string;
  type: AccountType;
  openingBalanceMinor: number;
  statementDay: number | null;
  dueDay: number | null;
  creditLimitMinor: number | null;
};

type Props = {
  initial?: AccountFormInitial;
  lockedType?: boolean;
  submitLabel: string;
  onSubmit: (parsedInput: AccountInput) => Promise<void>;
};

export default function AccountForm({ initial, lockedType = false, submitLabel, onSubmit }: Props) {
  const [name, setName] = useState(initial?.name ?? '');
  const [type, setType] = useState<AccountType>(initial?.type ?? 'bank');
  const [opening, setOpening] = useState(
    initial ? formatTRYInput(initial.openingBalanceMinor) : '0',
  );
  const [statementDay, setStatementDay] = useState(
    initial?.statementDay != null ? String(initial.statementDay) : '',
  );
  const [dueDay, setDueDay] = useState(initial?.dueDay != null ? String(initial.dueDay) : '');
  const [limit, setLimit] = useState(
    initial?.creditLimitMinor != null ? formatTRYInput(initial.creditLimitMinor) : '',
  );
  const [saving, setSaving] = useState(false);

  async function handleSubmit() {
    setSaving(true);
    try {
      const parsed = accountInputSchema.parse({
        name: name.trim(),
        type,
        openingBalanceMinor: parseTRY(opening.trim() || '0'),
        statementDay: type === 'credit_card' && statementDay.trim() ? Number(statementDay) : null,
        dueDay: type === 'credit_card' && dueDay.trim() ? Number(dueDay) : null,
        creditLimitMinor: type === 'credit_card' && limit.trim() ? parseTRY(limit.trim()) : null,
      });
      await onSubmit(parsed);
      if (!initial) {
        setName('');
        setOpening('0');
        setStatementDay('');
        setDueDay('');
        setLimit('');
      }
    } catch (cause) {
      Alert.alert('Hesap kaydedilemedi', toUserMessage(cause));
    } finally {
      setSaving(false);
    }
  }

  return (
    <View style={styles.container}>
      <TextInput style={styles.input} placeholder="Hesap adı" value={name} onChangeText={setName} />
      <View style={styles.row}>
        {(lockedType ? [type] : ACCOUNT_FORM_TYPES).map((option) => (
          <AppButton
            key={option}
            title={TYPE_LABELS[option]}
            selected={type === option}
            disabled={lockedType}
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
        <AppButton title={submitLabel} primary onPress={() => void handleSubmit()} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: 8 },
  input: { borderWidth: 1, borderColor: '#d1d5db', borderRadius: 8, padding: 12, fontSize: 15 },
  row: { flexDirection: 'row', gap: 6, flexWrap: 'wrap' },
});
