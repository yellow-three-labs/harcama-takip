import { Ionicons } from '@expo/vector-icons';
import { DateTimePickerAndroid, type DateTimePickerEvent } from '@react-native-community/datetimepicker';
import { isNull } from 'drizzle-orm';
import { useLiveQuery } from 'drizzle-orm/expo-sqlite';
import { format, startOfDay } from 'date-fns';
import { tr } from 'date-fns/locale';
import { useState, type ReactNode } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  StyleSheet,
  Switch,
  Text,
  View,
} from 'react-native';

import AppButton from '@/src/components/AppButton';
import { Card } from '@/src/components/Card';
import KeyboardAwareScrollView from '@/src/components/KeyboardAwareScrollView';
import { TextField } from '@/src/components/TextField';
import { selectableAccountsQuery } from '@/src/db/repositories/accounts';
import { categories as categoriesTable } from '@/src/db/schema';
import type { RecurringRuleInput } from '@/src/db/repositories/recurring';
import { formatTRYInput, parseTRY, sanitizeAmountInput } from '@/src/domain/money';
import type { TransactionType } from '@/src/domain/types';
import { useDatabase } from '@/src/features/bootstrap/DatabaseContext';
import { toUserMessage } from '@/src/lib/errors';
import { useTheme } from '@/src/theme';

const TYPE_OPTIONS: Array<{ value: TransactionType; label: string }> = [
  { value: 'expense', label: 'Gider' },
  { value: 'income', label: 'Gelir' },
  { value: 'transfer', label: 'Transfer' },
];

const FREQ_OPTIONS = [
  { value: 'monthly' as const, label: 'Aylık' },
  { value: 'weekly' as const, label: 'Haftalık' },
  { value: 'yearly' as const, label: 'Yıllık' },
];

const WEEKDAYS = ['Paz', 'Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt'];

export type RecurringRuleFormInitial = {
  name: string;
  type: TransactionType;
  accountId: string;
  toAccountId: string | null;
  categoryId: string | null;
  amountMinor: number | null;
  note: string | null;
  frequency: 'monthly' | 'weekly' | 'yearly' | null;
  dayOfMonth: number | null;
  weekday: number | null;
  monthOfYear: number | null;
  nextDueDate: Date | null;
  endDate: Date | null;
  paused: boolean;
};

type Props = {
  initial?: RecurringRuleFormInitial;
  saveLabel: string;
  onSave: (input: RecurringRuleInput) => Promise<void>;
  footer?: ReactNode;
};

function safeParse(value: string): number | null {
  try {
    if (!value.trim()) return null;
    return parseTRY(value.trim());
  } catch {
    return null;
  }
}

export default function RecurringRuleForm({ initial, saveLabel, onSave, footer }: Props) {
  const { theme } = useTheme();
  const db = useDatabase();

  const [name, setName] = useState(initial?.name ?? '');
  const [type, setType] = useState<TransactionType>(initial?.type ?? 'expense');
  const [accountId, setAccountId] = useState<string | null>(initial?.accountId ?? null);
  const [toAccountId, setToAccountId] = useState<string | null>(initial?.toAccountId ?? null);
  const [categoryId, setCategoryId] = useState<string | null>(initial?.categoryId ?? null);
  const [variableAmount, setVariableAmount] = useState(initial ? initial.amountMinor == null : false);
  const [amountText, setAmountText] = useState(
    initial?.amountMinor != null ? sanitizeAmountInput(formatTRYInput(initial.amountMinor)) : '',
  );
  const [note, setNote] = useState(initial?.note ?? '');

  const [repeating, setRepeating] = useState(initial ? initial.frequency != null : true);
  const [frequency, setFrequency] = useState<'monthly' | 'weekly' | 'yearly'>(initial?.frequency ?? 'monthly');
  const [dayOfMonth, setDayOfMonth] = useState(String(initial?.dayOfMonth ?? new Date().getDate()));
  const [weekday, setWeekday] = useState<number>(initial?.weekday ?? new Date().getDay());
  const [monthOfYear, setMonthOfYear] = useState(String(initial?.monthOfYear ?? (new Date().getMonth() + 1)));
  const [startDate, setStartDate] = useState<Date>(initial?.nextDueDate ?? new Date());
  const [endDate, setEndDate] = useState<Date | null>(initial?.endDate ?? null);
  const [paused, setPaused] = useState(initial?.paused ?? false);
  const [saving, setSaving] = useState(false);

  const { data: accountRows } = useLiveQuery(selectableAccountsQuery(db), [db]);
  const { data: categoryRows } = useLiveQuery(
    db.select().from(categoriesTable).where(isNull(categoriesTable.deletedAt)),
    [db],
  );

  const accountList = accountRows ?? [];
  const effectiveAccountId = accountId ?? accountList[0]?.id ?? null;
  const relevantCategories = (categoryRows ?? []).filter(
    (c) => c.kind === (type === 'income' ? 'income' : 'expense'),
  );

  function openDate(field: 'start' | 'end') {
    const current = field === 'start' ? startDate : (endDate ?? new Date());
    DateTimePickerAndroid.open({
      value: current,
      mode: 'date',
      onChange: (_e: DateTimePickerEvent, selected?: Date) => {
        if (!selected) return;
        if (field === 'start') setStartDate(selected);
        else setEndDate(selected);
      },
    });
  }

  async function handleSave() {
    const trimmed = name.trim();
    if (!trimmed) {
      Alert.alert('Eksik bilgi', 'Kural adı zorunludur.');
      return;
    }
    if (!effectiveAccountId) {
      Alert.alert('Eksik bilgi', 'Hesap seçin.');
      return;
    }
    if (type === 'transfer' && (!toAccountId || toAccountId === effectiveAccountId)) {
      Alert.alert('Eksik bilgi', 'Transfer için farklı bir hedef hesap seçin.');
      return;
    }

    const amountMinor = variableAmount ? null : safeParse(amountText);
    if (!variableAmount && (amountMinor == null || amountMinor <= 0)) {
      Alert.alert('Eksik bilgi', 'Geçerli bir tutar girin ya da "Her ay farklı" seçin.');
      return;
    }

    const dayNum = Number(dayOfMonth);
    const monthNum = Number(monthOfYear);

    if (repeating) {
      if (frequency === 'monthly' && (!Number.isInteger(dayNum) || dayNum < 1 || dayNum > 31)) {
        Alert.alert('Eksik bilgi', 'Ayın günü 1-31 arasında olmalıdır.');
        return;
      }
      if (frequency === 'weekly' && (weekday < 0 || weekday > 6)) {
        Alert.alert('Eksik bilgi', 'Haftanın günü seçin.');
        return;
      }
      if (frequency === 'yearly') {
        if (!Number.isInteger(monthNum) || monthNum < 1 || monthNum > 12) {
          Alert.alert('Eksik bilgi', 'Ay 1-12 arasında olmalıdır.');
          return;
        }
        if (!Number.isInteger(dayNum) || dayNum < 1 || dayNum > 31) {
          Alert.alert('Eksik bilgi', 'Gün 1-31 arasında olmalıdır.');
          return;
        }
      }
    }

    setSaving(true);
    try {
      await onSave({
        name: trimmed,
        type,
        accountId: effectiveAccountId,
        toAccountId: type === 'transfer' ? toAccountId : null,
        categoryId: type === 'transfer' ? null : categoryId,
        amountMinor,
        note: note.trim() || null,
        frequency: repeating ? frequency : null,
        dayOfMonth: repeating && frequency !== 'weekly' ? dayNum : null,
        weekday: repeating && frequency === 'weekly' ? weekday : null,
        monthOfYear: repeating && frequency === 'yearly' ? monthNum : null,
        startDate: repeating ? startDate : null,
        nextDueDate: repeating ? startDate : null,
        endDate: repeating ? endDate : null,
        paused,
      });
    } catch (cause) {
      Alert.alert('Kaydedilemedi', toUserMessage(cause));
    } finally {
      setSaving(false);
    }
  }

  return (
    <KeyboardAwareScrollView
      style={{ flex: 1, backgroundColor: theme.colors.background }}
      contentContainerStyle={[styles.container, { backgroundColor: theme.colors.background }]}>
      <Text style={[styles.heading, { color: theme.colors.text }]}>Ad</Text>
      <TextField value={name} onChangeText={setName} placeholder="Örn. Kira, Doğalgaz" />

      <Text style={[styles.heading, { color: theme.colors.text }]}>Tür</Text>
      <View style={styles.row}>
        {TYPE_OPTIONS.map((o) => (
          <AppButton key={o.value} title={o.label} selected={type === o.value} onPress={() => { setType(o.value); setCategoryId(null); }} />
        ))}
      </View>

      <Text style={[styles.heading, { color: theme.colors.text }]}>Hesap</Text>
      <View style={styles.row}>
        {accountList.map((a) => (
          <AppButton key={a.id} title={a.name} selected={effectiveAccountId === a.id} onPress={() => { setAccountId(a.id); if (toAccountId === a.id) setToAccountId(null); }} />
        ))}
      </View>

      {type === 'transfer' ? (
        <>
          <Text style={[styles.heading, { color: theme.colors.text }]}>Hedef hesap</Text>
          <View style={styles.row}>
            {accountList.filter((a) => a.id !== effectiveAccountId).map((a) => (
              <AppButton key={a.id} title={a.name} selected={toAccountId === a.id} onPress={() => setToAccountId(a.id)} />
            ))}
          </View>
        </>
      ) : (
        <>
          <Text style={[styles.heading, { color: theme.colors.text }]}>Kategori</Text>
          <View style={styles.row}>
            {relevantCategories.filter((c) => c.parentId == null).map((parent) => {
              const children = relevantCategories.filter((c) => c.parentId === parent.id);
              return (
                <View key={parent.id} style={styles.row}>
                  <AppButton title={`${parent.icon ?? ''} ${parent.name}`.trim()} selected={categoryId === parent.id} onPress={() => setCategoryId(parent.id)} />
                  {children.map((child) => (
                    <AppButton key={child.id} title={`${child.icon ?? ''} ${parent.name} › ${child.name}`.trim()} selected={categoryId === child.id} onPress={() => setCategoryId(child.id)} />
                  ))}
                </View>
              );
            })}
          </View>
        </>
      )}

      <View style={styles.toggleRow}>
        <Text style={[styles.toggleLabel, { color: theme.colors.text }]}>Her ay farklı (değişken)</Text>
        <Switch value={variableAmount} onValueChange={setVariableAmount} trackColor={{ false: theme.colors.border, true: theme.colors.primary }} />
      </View>
      {!variableAmount ? (
        <TextField
          placeholder="Tutar"
          value={amountText}
          onChangeText={(v) => setAmountText(sanitizeAmountInput(v))}
          keyboardType="decimal-pad"
          rightIcon={<Text style={{ fontSize: 20, color: theme.colors.textMuted }}>₺</Text>}
        />
      ) : (
        <Text style={[styles.hint, { color: theme.colors.textMuted }]}>Tutar her dönem girilecek (bekleyen olarak çıkar).</Text>
      )}

      <Text style={[styles.heading, { color: theme.colors.text }]}>Not</Text>
      <TextField value={note} onChangeText={setNote} placeholder="İsteğe bağlı" />

      <View style={styles.toggleRow}>
        <Text style={[styles.toggleLabel, { color: theme.colors.text }]}>Tekrarla</Text>
        <Switch value={repeating} onValueChange={setRepeating} trackColor={{ false: theme.colors.border, true: theme.colors.primary }} />
      </View>

      {repeating ? (
        <Card style={styles.section}>
          <Text style={[styles.heading, { color: theme.colors.text, marginTop: 0 }]}>Sıklık</Text>
          <View style={styles.row}>
            {FREQ_OPTIONS.map((o) => (
              <AppButton key={o.value} title={o.label} selected={frequency === o.value} onPress={() => setFrequency(o.value)} />
            ))}
          </View>

          {frequency === 'monthly' ? (
            <>
              <Text style={[styles.label, { color: theme.colors.text }]}>Ayın günü (1-31)</Text>
              <TextField value={dayOfMonth} onChangeText={(v) => setDayOfMonth(v.replace(/\D/g, ''))} keyboardType="number-pad" placeholder="Örn. 15" />
              <Text style={[styles.hint, { color: theme.colors.textMuted }]}>Ayda o gün yoksa ayın son günü kullanılır.</Text>
            </>
          ) : null}

          {frequency === 'weekly' ? (
            <>
              <Text style={[styles.label, { color: theme.colors.text }]}>Haftanın günü</Text>
              <View style={styles.row}>
                {WEEKDAYS.map((label, i) => (
                  <AppButton key={label} title={label} selected={weekday === i} onPress={() => setWeekday(i)} />
                ))}
              </View>
            </>
          ) : null}

          {frequency === 'yearly' ? (
            <>
              <Text style={[styles.label, { color: theme.colors.text }]}>Ay (1-12)</Text>
              <TextField value={monthOfYear} onChangeText={(v) => setMonthOfYear(v.replace(/\D/g, ''))} keyboardType="number-pad" placeholder="Örn. 4" />
              <Text style={[styles.label, { color: theme.colors.text }]}>Gün (1-31)</Text>
              <TextField value={dayOfMonth} onChangeText={(v) => setDayOfMonth(v.replace(/\D/g, ''))} keyboardType="number-pad" placeholder="Örn. 10" />
            </>
          ) : null}

          <Text style={[styles.label, { color: theme.colors.text }]}>Başlangıç / ilk vade tarihi</Text>
          <Pressable accessibilityRole="button" onPress={() => openDate('start')} style={styles.dateField}>
            <Text style={[styles.dateText, { color: theme.colors.text }]}>{format(startDate, 'd MMMM yyyy', { locale: tr })}</Text>
            <Ionicons name="calendar-outline" size={20} color={theme.colors.primary} />
          </Pressable>
          {!initial && !variableAmount && startOfDay(startDate).getTime() < startOfDay(new Date()).getTime() ? (
            <Text style={[styles.hint, { color: theme.colors.textMuted }]}>
              Geçmiş bir tarih seçtin: o tarihten bugüne kadarki dönemler de kendiliğinden kaydedilecek. Bunları daha önce elle girdiysen çift kayıt olur.
            </Text>
          ) : null}

          <Text style={[styles.label, { color: theme.colors.text }]}>Bitiş tarihi (isteğe bağlı)</Text>
          <Pressable accessibilityRole="button" onPress={() => openDate('end')} style={styles.dateField}>
            <Text style={[styles.dateText, { color: theme.colors.text }]}>
              {endDate ? format(endDate, 'd MMMM yyyy', { locale: tr }) : 'Seçilmedi'}
            </Text>
            <Ionicons name="calendar-outline" size={20} color={theme.colors.primary} />
          </Pressable>
          {endDate ? (
            <AppButton title="Bitiş tarihini kaldır" onPress={() => setEndDate(null)} />
          ) : null}
        </Card>
      ) : (
        <Text style={[styles.hint, { color: theme.colors.textMuted }]}>Tekrar kapalı: bu kayıt şablon olarak kaydedilir.</Text>
      )}

      {initial?.frequency != null ? (
        <View style={styles.toggleRow}>
          <Text style={[styles.toggleLabel, { color: theme.colors.text }]}>Duraklat</Text>
          <Switch value={paused} onValueChange={setPaused} trackColor={{ false: theme.colors.border, true: theme.colors.primary }} />
        </View>
      ) : null}

      {saving ? <ActivityIndicator color={theme.colors.primary} /> : <AppButton title={saveLabel} primary onPress={() => void handleSave()} />}
      {footer}
    </KeyboardAwareScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: 16, paddingBottom: 100, gap: 8 },
  heading: { fontSize: 16, fontWeight: '700', marginTop: 10 },
  label: { fontSize: 14, fontWeight: '600', marginTop: 6 },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  toggleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 12 },
  toggleLabel: { fontSize: 16, fontWeight: '600' },
  hint: { fontSize: 12 },
  section: { padding: 12, borderRadius: 10, gap: 8 },
  dateField: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 48, paddingHorizontal: 12, borderRadius: 8 },
  dateText: { fontSize: 15 },
});
