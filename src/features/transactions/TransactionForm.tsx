import { Ionicons } from '@expo/vector-icons';
import DateTimePicker, {
  DateTimePickerAndroid,
  type DateTimePickerEvent,
} from '@react-native-community/datetimepicker';
import { isNull } from 'drizzle-orm';
import { useLiveQuery } from 'drizzle-orm/expo-sqlite';
import { format } from 'date-fns';
import { tr } from 'date-fns/locale';
import { router } from 'expo-router';
import { useState, type ReactNode } from 'react';
import {
  ActivityIndicator,
  Alert,
  Keyboard,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';

import AppButton from '@/src/components/AppButton';
import { Card } from '@/src/components/Card';
import KeyboardAwareScrollView from '@/src/components/KeyboardAwareScrollView';
import { TextField } from '@/src/components/TextField';
import { peopleQuery, selectableAccountsQuery } from '@/src/db/repositories/accounts';
import { createCategory } from '@/src/db/repositories/categories';
import type { TransactionInput } from '@/src/db/repositories/transactions';
import { categories as categoriesTable } from '@/src/db/schema';
import { buildInstallmentSchedule } from '@/src/domain/installments';
import { formatTRY, formatTRYInput, parseTRY, sanitizeAmountInput } from '@/src/domain/money';
import { validateSplits } from '@/src/domain/splits';
import type { TransactionType } from '@/src/domain/types';
import { useDatabase } from '@/src/features/bootstrap/DatabaseContext';
import { toUserMessage } from '@/src/lib/errors';
import { useTheme } from '@/src/theme';

const TYPE_OPTIONS: Array<{ value: TransactionType; label: string }> = [
  { value: 'expense', label: 'Gider' },
  { value: 'income', label: 'Gelir' },
  { value: 'transfer', label: 'Transfer' },
];

type SplitRow = { key: string; categoryId: string | null; amount: string; note: string };

/** Düzenleme ekranı mevcut işlemin tüm form alanlarını bu yapıyla verir. */
export type TransactionFormInitial = {
  type: TransactionType;
  accountId: string;
  toAccountId: string | null;
  amountMinor: number;
  categoryId: string | null;
  date: Date;
  note: string | null;
  splits: Array<{ categoryId: string | null; amountMinor: number; note: string | null }>;
  installment: { count: number; interestMinor: number } | null;
  /** Gidere bağlı nakit iade tutarı; yoksa null. */
  cashbackMinor: number | null;
};

type TransactionFormProps = {
  initial?: TransactionFormInitial;
  saveLabel: string;
  onSave: (input: TransactionInput) => Promise<void>;
  /** Düzenleme ekranındaki sil düğmesi gibi ek eylemler. */
  footer?: ReactNode;
  /** Tutar alanına açılışta odaklan (örn. bekleyen kural onayı). */
  autoFocusAmount?: boolean;
};

function safeParse(value: string): number | null {
  try {
    if (!value.trim()) return null;
    return parseTRY(value.trim());
  } catch {
    return null;
  }
}

/** Yeni ekleme ve düzenleme ekranlarının paylaştığı işlem formu. */
export default function TransactionForm({
  initial,
  saveLabel,
  onSave,
  footer,
  autoFocusAmount,
}: TransactionFormProps) {
  const { theme } = useTheme();
  const db = useDatabase();
  const [type, setType] = useState<TransactionType>(initial?.type ?? 'expense');
  const [amountText, setAmountText] = useState(
    initial && initial.amountMinor > 0 ? sanitizeAmountInput(formatTRYInput(initial.amountMinor)) : '',
  );
  const [accountId, setAccountId] = useState<string | null>(initial?.accountId ?? null);
  const [toAccountId, setToAccountId] = useState<string | null>(initial?.toAccountId ?? null);
  const [categoryId, setCategoryId] = useState<string | null>(initial?.categoryId ?? null);
  const [date, setDate] = useState(initial?.date ?? new Date());
  const [note, setNote] = useState(initial?.note ?? '');
  const [cashbackEnabled, setCashbackEnabled] = useState((initial?.cashbackMinor ?? 0) > 0);
  const [cashbackText, setCashbackText] = useState(
    initial?.cashbackMinor
      ? sanitizeAmountInput(formatTRYInput(initial.cashbackMinor))
      : '',
  );
  const [splitEnabled, setSplitEnabled] = useState((initial?.splits.length ?? 0) > 0);
  const [rows, setRows] = useState<SplitRow[]>(() =>
    initial?.splits.length
      ? initial.splits.map((split, index) => ({
          key: `baslangic-${index}`,
          categoryId: split.categoryId,
          amount: sanitizeAmountInput(formatTRYInput(split.amountMinor)),
          note: split.note ?? '',
        }))
      : [{ key: '1', categoryId: null, amount: '', note: '' }],
  );
  const [installmentEnabled, setInstallmentEnabled] = useState(initial?.installment != null);
  const [installmentCount, setInstallmentCount] = useState(
    String(initial?.installment?.count ?? 6),
  );
  const [interestText, setInterestText] = useState(
    initial?.installment
      ? sanitizeAmountInput(formatTRYInput(initial.installment.interestMinor))
      : '0',
  );
  const [saving, setSaving] = useState(false);
  // Hızlı kategori ekleme modalı
  const [showNewCategory, setShowNewCategory] = useState(false);
  const [newCategoryName, setNewCategoryName] = useState('');
  const [newCategoryIcon, setNewCategoryIcon] = useState('');
  const [creatingCategory, setCreatingCategory] = useState(false);

  const { data: accountRows } = useLiveQuery(selectableAccountsQuery(db), [db]);
  // Yalnız düzenlenen borç hareketinin kişi hesabı seçiciye eklenir; yeni
  // işlem formunda kişi hesapları hiç görünmez.
  const { data: personRows } = useLiveQuery(peopleQuery(db), [db]);
  const { data: categoryRows } = useLiveQuery(
    db.select().from(categoriesTable).where(isNull(categoriesTable.deletedAt)),
    [db],
  );

  const accountList = [
    ...(accountRows ?? []),
    ...(personRows ?? []).filter(
      (person) => person.id === initial?.accountId || person.id === initial?.toAccountId,
    ),
  ];
  const effectiveAccountId = accountId ?? accountList[0]?.id ?? null;
  const selectedAccount = accountList.find((account) => account.id === effectiveAccountId) ?? null;
  const hasNoAccounts = accountList.length === 0;
  const cardAccount =
    type === 'expense' &&
    selectedAccount?.type === 'credit_card' &&
    selectedAccount.statementDay != null
      ? selectedAccount
      : null;
  const relevantCategories = (categoryRows ?? []).filter(
    (category) => category.kind === (type === 'income' ? 'income' : 'expense'),
  );

  const amountMinor = safeParse(amountText);
  const cashbackMinor = safeParse(cashbackText);
  const cashbackValid =
    !cashbackEnabled ||
    (cashbackMinor != null && cashbackMinor > 0 && amountMinor != null && cashbackMinor <= amountMinor);
  const cashbackError = !cashbackEnabled
    ? null
    : cashbackMinor == null || cashbackMinor <= 0
      ? "Nakit iade tutarı 0'dan büyük olmalı"
      : amountMinor != null && cashbackMinor > amountMinor
        ? 'Nakit iade tutarı giderden büyük olamaz'
        : null;
  const splitAmounts = rows.map((row) => safeParse(row.amount));
  // Boş/geçersiz satır kalanı sıfırlamasın; yalnızca geçerli tutarlar sayılsın.
  const validSplitAmounts = splitAmounts.filter((value): value is number => value != null && value > 0);
  const splitsValid = !splitEnabled || validSplitAmounts.length === splitAmounts.length;
  const splitSum = validSplitAmounts.reduce<number>((sum, value) => sum + value, 0);
  const remaining = (amountMinor ?? 0) - splitSum;

  const count = Number(installmentCount);
  const interestMinor = safeParse(interestText) ?? 0;
  const validInstallmentCount = Number.isInteger(count) && count >= 2 && count <= 12;
  const schedule =
    cardAccount &&
    installmentEnabled &&
    amountMinor != null &&
    amountMinor > 0 &&
    validInstallmentCount
      ? buildInstallmentSchedule({
          totalMinor: amountMinor,
          count,
          statementDay: cardAccount.statementDay!,
          interestMinor,
          purchaseDate: date,
        })
      : [];

  const canSave =
    !saving &&
    amountMinor != null &&
    amountMinor > 0 &&
    effectiveAccountId != null &&
    (type !== 'transfer' || (toAccountId != null && toAccountId !== effectiveAccountId)) &&
    (!splitEnabled || (splitsValid && remaining === 0)) &&
    (!installmentEnabled || (cardAccount != null && validInstallmentCount)) &&
    cashbackValid;

  function changeType(next: TransactionType) {
    if (next === type) return;
    setType(next);
    setCategoryId(null);
    if (next !== 'expense') {
      setInstallmentEnabled(false);
      setCashbackEnabled(false);
    }
    if (next === 'transfer') setSplitEnabled(false);
  }

  function toggleSplit(value: boolean) {
    if (value && installmentEnabled) {
      Alert.alert('Prototip sınırı', 'Bölme ve taksit aynı işlemde kullanılamaz. Önce taksiti kapatın.');
      return;
    }
    setSplitEnabled(value);
  }

  function toggleInstallment(value: boolean) {
    if (value && splitEnabled) {
      Alert.alert('Prototip sınırı', 'Bölme ve taksit aynı işlemde kullanılamaz. Önce bölmeyi kapatın.');
      return;
    }
    setInstallmentEnabled(value);
  }

  function updateRow(key: string, patch: Partial<SplitRow>) {
    setRows((current) => current.map((row) => (row.key === key ? { ...row, ...patch } : row)));
  }

  function handleDateChange(event: DateTimePickerEvent, selected?: Date) {
    if (event.type === 'set' && selected) setDate(selected);
  }

  function openDatePicker() {
    DateTimePickerAndroid.open({
      value: date,
      mode: 'date',
      onChange: handleDateChange,
    });
  }

  function goToAccounts() {
    router.dismissAll();
    router.replace('/(tabs)/accounts');
  }

  function showNoAccountAlert() {
    Alert.alert('Hesap yok', 'İşlem eklemek için önce bir hesap ekleyin.', [
      { text: 'Vazgeç', style: 'cancel' },
      { text: 'Hesap ekle', onPress: goToAccounts },
    ]);
  }

  async function handleSave() {
    if (hasNoAccounts) {
      showNoAccountAlert();
      return;
    }
    if (!canSave || amountMinor == null || effectiveAccountId == null) return;
    setSaving(true);
    try {
      if (splitEnabled && rows.length > 0) {
        validateSplits(
          amountMinor,
          rows.map((row) => ({ amountMinor: safeParse(row.amount) ?? 0 })),
        );
      }
      await onSave({
        type,
        accountId: effectiveAccountId,
        toAccountId: type === 'transfer' ? toAccountId : null,
        amountMinor,
        categoryId: type === 'transfer' ? null : categoryId,
        date,
        note: note.trim() || null,
        splits: splitEnabled
          ? rows.map((row) => ({
              categoryId: row.categoryId,
              amountMinor: safeParse(row.amount) ?? 0,
              note: row.note.trim() || null,
            }))
          : undefined,
        // Düzenlemede anahtar kapatıldıysa null; hiç dokunulmadıysa undefined
        // gönderilir, böylece updateTransaction mevcut planı korur.
        installment: installmentEnabled
          ? { count, interestMinor }
          : initial?.installment != null
            ? null
            : undefined,
        cashbackMinor:
          type === 'expense' && cashbackEnabled ? cashbackMinor : null,
      });
    } catch (cause) {
      Alert.alert('İşlem kaydedilemedi', toUserMessage(cause));
    } finally {
      setSaving(false);
    }
  }

  return (
    <KeyboardAwareScrollView
      style={{ flex: 1, backgroundColor: theme.colors.background }}
      contentContainerStyle={[styles.container, { backgroundColor: theme.colors.background }]}
      keyboardShouldPersistTaps="handled">
      {hasNoAccounts ? (
        <Card style={styles.warningBox}>
          <Text style={[styles.warningText, { color: theme.colors.warning }]}>İşlem eklemek için önce bir hesap gerekiyor.</Text>
          <AppButton title="Hesap ekle" onPress={goToAccounts} />
        </Card>
      ) : null}

      <Text style={[styles.heading, { color: theme.colors.text }]}>İşlem türü</Text>
      <View style={styles.row}>
        {TYPE_OPTIONS.map((option) => (
          <AppButton
            key={option.value}
            title={option.label}
            selected={type === option.value}
            onPress={() => changeType(option.value)}
          />
        ))}
      </View>

      <Text style={[styles.heading, { color: theme.colors.text }]}>Tutar</Text>
      <TextField
        placeholder="Örn. 1250,75"
        value={amountText}
        onChangeText={(value) => setAmountText(sanitizeAmountInput(value))}
        keyboardType="decimal-pad"
        autoFocus={autoFocusAmount}
        rightIcon={<Text style={{ fontSize: 20, color: theme.colors.textMuted }}>₺</Text>}
      />

      <Text style={[styles.heading, { color: theme.colors.text }]}>Hesap</Text>
      <View style={styles.row}>
        {accountList.map((account) => (
          <AppButton
            key={account.id}
            title={account.name}
            selected={effectiveAccountId === account.id}
            onPress={() => {
              if (account.id === effectiveAccountId) return;
              setAccountId(account.id);
              setToAccountId(null);
              setInstallmentEnabled(false);
            }}
          />
        ))}
      </View>
      {type === 'transfer' ? (
        <>
          <Text style={[styles.heading, { color: theme.colors.text }]}>Hedef hesap</Text>
          <View style={styles.row}>
            {accountList
              .filter((account) => account.id !== effectiveAccountId)
              .map((account) => (
                <AppButton
                  key={account.id}
                  title={account.name}
                  selected={toAccountId === account.id}
                  onPress={() => setToAccountId(account.id)}
                />
              ))}
          </View>
        </>
      ) : (
        <>
          <Text style={[styles.heading, { color: theme.colors.text }]}>Kategori</Text>
          <View style={styles.row}>
            {(() => {
              // Ana kategorileri ve alt kategorileri ayrı ayrı göster
              const parents = relevantCategories.filter((c) => c.parentId == null);
              const children = relevantCategories.filter((c) => c.parentId != null);
              const elements: React.ReactNode[] = [];

              parents.forEach((parent) => {
                const parentChildren = children.filter((c) => c.parentId === parent.id);
                // Ana kategori butonu
                elements.push(
                  <AppButton
                    key={parent.id}
                    title={`${parent.icon ?? ''} ${parent.name}`.trim()}
                    selected={categoryId === parent.id}
                    onPress={() => setCategoryId(parent.id)}
                  />,
                );
                // Alt kategoriler
                parentChildren.forEach((child) => {
                  elements.push(
                    <AppButton
                      key={child.id}
                      title={`${child.icon ?? ''} ${parent.name} › ${child.name}`.trim()}
                      selected={categoryId === child.id}
                      onPress={() => setCategoryId(child.id)}
                    />,
                  );
                });
              });

              // Parent'i olmayan alt kategoriler (data bozuksa)
              const orphans = children.filter((c) => !parents.some((p) => p.id === c.parentId));
              orphans.forEach((child) => {
                elements.push(
                  <AppButton
                    key={child.id}
                    title={`${child.icon ?? ''} ${child.name}`.trim()}
                    selected={categoryId === child.id}
                    onPress={() => setCategoryId(child.id)}
                  />,
                );
              });

              // "+ Yeni" butonu
              elements.push(
                <AppButton
                  key="new-category"
                  title="+ Yeni"
                  onPress={() => {
                    setNewCategoryName('');
                    setNewCategoryIcon('');
                    setShowNewCategory(true);
                  }}
                />,
              );

              return elements;
            })()}
          </View>
        </>
      )}

      <Text style={[styles.heading, { color: theme.colors.text }]}>Tarih</Text>
      {Platform.OS === 'ios' ? (
        <DateTimePicker
          value={date}
          mode="date"
          display="default"
          locale="tr-TR"
          onChange={handleDateChange}
        />
      ) : (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Tarih seç"
          onPress={openDatePicker}
          style={styles.dateField}>
          <Text style={[styles.dateText, { color: theme.colors.text }]}>{format(date, 'd MMMM yyyy', { locale: tr })}</Text>
          <Ionicons name="calendar-outline" size={20} color={theme.colors.primary} />
        </Pressable>
      )}

      {type === 'expense' ? (
        <>
          <View style={styles.toggleRow}>
            <Text style={[styles.toggleLabel, { color: theme.colors.text }]}>Nakit iade</Text>
            <Switch
              value={cashbackEnabled}
              onValueChange={setCashbackEnabled}
              trackColor={{ false: theme.colors.border, true: theme.colors.primary }}
            />
          </View>
          {cashbackEnabled ? (
            <>
              <TextField
                placeholder="İade tutarı"
                value={cashbackText}
                onChangeText={(value) => setCashbackText(sanitizeAmountInput(value))}
                keyboardType="decimal-pad"
                rightIcon={<Text style={{ fontSize: 20, color: theme.colors.textMuted }}>₺</Text>}
              />
              {cashbackError ? (
                <Text style={[styles.warning, { color: theme.colors.expense }]}>{cashbackError}</Text>
              ) : null}
            </>
          ) : null}
        </>
      ) : null}

      <Text style={[styles.heading, { color: theme.colors.text }]}>Not</Text>
      <TextField value={note} onChangeText={setNote} placeholder="İsteğe bağlı" multiline />

      {type !== 'transfer' ? (
        <View style={styles.toggleRow}>
          <Text style={[styles.toggleLabel, { color: theme.colors.text }]}>Böl (alt kalemler)</Text>
          <Switch
            value={splitEnabled}
            onValueChange={toggleSplit}
            trackColor={{ false: theme.colors.border, true: theme.colors.primary }}
          />
        </View>
      ) : null}
      <Text style={[styles.hint, { color: theme.colors.textMuted }]}>Bölme ve taksit aynı anda seçilemez (prototip sınırı).</Text>

      {splitEnabled ? (
        <Card style={styles.section}>
          {rows.map((row, index) => (
            <View key={row.key} style={styles.splitRow}>
              <Text style={[styles.splitTitle, { color: theme.colors.text }]}>Alt kalem {index + 1}</Text>
              <View style={styles.row}>
                {relevantCategories.map((category) => (
                  <AppButton
                    key={category.id}
                    title={category.name}
                    selected={row.categoryId === category.id}
                    onPress={() => updateRow(row.key, { categoryId: category.id })}
                  />
                ))}
              </View>
              <TextField
                placeholder="Tutar"
                value={row.amount}
                onChangeText={(value) => updateRow(row.key, { amount: sanitizeAmountInput(value) })}
                keyboardType="decimal-pad"
                rightIcon={<Text style={{ fontSize: 20, color: theme.colors.textMuted }}>₺</Text>}
              />
              <TextField
                placeholder="Not"
                value={row.note}
                onChangeText={(value) => updateRow(row.key, { note: value })}
              />
              {rows.length > 1 ? (
                <AppButton
                  title="Satırı sil"
                  onPress={() => setRows((current) => current.filter((item) => item.key !== row.key))}
                />
              ) : null}
            </View>
          ))}
          <AppButton
            title="Alt kalem ekle"
            onPress={() =>
              setRows((current) => [
                ...current,
                { key: `${Date.now()}`, categoryId: null, amount: '', note: '' },
              ])
            }
          />
          <Text style={[styles.remaining, { color: remaining === 0 ? theme.colors.income : theme.colors.expense }]}>
            Kalan: {formatTRY(remaining)}
          </Text>
          {!splitsValid ? <Text style={[styles.warning, { color: theme.colors.expense }]}>Tüm alt kalemlere tutar girin</Text> : null}
        </Card>
      ) : null}

      {cardAccount ? (
        <View style={styles.toggleRow}>
          <Text style={[styles.toggleLabel, { color: theme.colors.text }]}>Taksit</Text>
          <Switch
            value={installmentEnabled}
            onValueChange={toggleInstallment}
            trackColor={{ false: theme.colors.border, true: theme.colors.primary }}
          />
        </View>
      ) : null}

      {installmentEnabled && cardAccount ? (
        <Card style={styles.section}>
          <Text style={[styles.hint, { color: theme.colors.textMuted }]}>Kesim günü: {cardAccount.statementDay} (hesaptan alınır)</Text>
          <TextField
            placeholder="Taksit sayısı (2-12)"
            value={installmentCount}
            onChangeText={(value) => setInstallmentCount(value.replace(/\D/g, ''))}
            keyboardType="number-pad"
          />
          <TextField
            placeholder="Vade farkı (TL)"
            value={interestText}
            onChangeText={(value) => setInterestText(sanitizeAmountInput(value))}
            keyboardType="decimal-pad"
            rightIcon={<Text style={{ fontSize: 20, color: theme.colors.textMuted }}>₺</Text>}
          />
          {schedule.length > 0 ? (
            <View style={styles.preview}>
              <Text style={[styles.previewTitle, { color: theme.colors.text }]}>Taksit önizlemesi</Text>
              {schedule.map((item) => (
                <Text key={item.seq} style={[styles.previewRow, { color: theme.colors.textMuted }]}>
                  {format(item.statementDate, 'd MMM yyyy', { locale: tr })} —{' '}
                  {formatTRY(item.amountMinor + item.interestMinor)}
                </Text>
              ))}
            </View>
          ) : null}
        </Card>
      ) : null}

      {saving ? (
        <ActivityIndicator color={theme.colors.primary} />
      ) : (
        <AppButton
          title={saveLabel}
          primary
          // Hesap yokken de basılabilir kalsın; handleSave "Hesap yok" uyarısını gösterir.
          disabled={!canSave && !hasNoAccounts}
          onPress={() => void handleSave()}
        />
      )}
      {footer}

      {/* Hızlı kategori ekleme modalı */}
      <Modal
        visible={showNewCategory}
        transparent
        animationType="fade"
        onRequestClose={() => {
          setShowNewCategory(false);
          Keyboard.dismiss();
        }}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={styles.modalOverlay}
          keyboardVerticalOffset={0}
        >
          {/* Arka plan (kartın dışına dokunma) — absoluteFill ile tam ekran, kartın ARKASINDA */}
          <Pressable
            onPress={() => {
              setShowNewCategory(false);
              Keyboard.dismiss();
            }}
            style={[styles.modalBackdrop, StyleSheet.absoluteFill]}
            accessibilityLabel="Modalı kapat"
          />
          {/* Kart — Pressable'ın KARDEŞİ, üstte; karta dokunma arka plana geçmez */}
          <Card style={styles.modal}>
            <Text style={[styles.modalTitle, { color: theme.colors.text }]}>
              Yeni {type === 'income' ? 'Gelir' : 'Gider'} Kategorisi
            </Text>
            <TextField
              placeholder="Kategori adı"
              value={newCategoryName}
              onChangeText={setNewCategoryName}
            />
            <TextField
              placeholder="İkon (emoji) - isteğe bağlı"
              value={newCategoryIcon}
              onChangeText={setNewCategoryIcon}
            />
            <View style={styles.modalActions}>
              <AppButton title="Vazgeç" onPress={() => {
                setShowNewCategory(false);
                Keyboard.dismiss();
              }} />
              <AppButton
                title={creatingCategory ? 'Ekleniyor...' : 'Ekle ve seç'}
                primary
                disabled={creatingCategory || !newCategoryName.trim()}
                onPress={async () => {
                  const name = newCategoryName.trim();
                  if (!name) return;
                  setCreatingCategory(true);
                  try {
                    const kind = type === 'income' ? 'income' : 'expense';
                    const category = await createCategory(db, {
                      name,
                      kind,
                      icon: newCategoryIcon.trim() || undefined,
                    });
                    setCategoryId(category.id);
                    setShowNewCategory(false);
                    setNewCategoryName('');
                    setNewCategoryIcon('');
                    Keyboard.dismiss();
                  } catch (cause) {
                    Alert.alert('Kategori eklenemedi', toUserMessage(cause));
                  } finally {
                    setCreatingCategory(false);
                  }
                }}
              />
            </View>
          </Card>
        </KeyboardAvoidingView>
      </Modal>
    </KeyboardAwareScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: 16, paddingBottom: 100, gap: 8 },
  warningBox: {
    padding: 12,
    borderRadius: 10,
    gap: 8,
  },
  warningText: { fontSize: 14, fontWeight: '600' },
  heading: { fontSize: 16, fontWeight: '700', marginTop: 10 },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  dateField: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 48,
    paddingHorizontal: 12,
    borderRadius: 8,
  },
  dateText: { fontSize: 15 },
  hint: { fontSize: 12 },
  toggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 12,
  },
  toggleLabel: { fontSize: 16, fontWeight: '600' },
  section: { padding: 12, borderRadius: 10, gap: 8 },
  splitRow: { padding: 10, borderRadius: 8, gap: 6 },
  splitTitle: { fontWeight: '600' },
  remaining: { fontSize: 15, fontWeight: '700' },
  warning: { fontSize: 12 },
  preview: { gap: 2 },
  previewTitle: { fontWeight: '700', marginTop: 6 },
  previewRow: { fontSize: 13 },
  // Modal styles
  modalOverlay: {
    flex: 1,
    justifyContent: 'flex-start',
    paddingTop: 80,
    paddingHorizontal: 16,
  },
  modalBackdrop: {
    flex: 1,
  },
  modal: {
    padding: 20,
    gap: 14,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 12,
    elevation: 10,
  },
  modalTitle: { fontSize: 18, fontWeight: '700', textAlign: 'center' },
  modalActions: { flexDirection: 'row', gap: 10, marginTop: 6 },
});