import { Ionicons } from '@expo/vector-icons';
import * as DocumentPicker from 'expo-document-picker';
import { File, Paths } from 'expo-file-system';
import * as LocalAuthentication from 'expo-local-authentication';
import { SecurityLevel } from 'expo-local-authentication';
import * as SecureStore from 'expo-secure-store';
import * as Sharing from 'expo-sharing';
import { useLiveQuery } from 'drizzle-orm/expo-sqlite';
import { format } from 'date-fns';
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from 'react-native';

import AppButton from '@/src/components/AppButton';
import { SegmentedControl } from '@/src/components/SegmentedControl';
import { useTheme } from '@/src/theme';
import { parseBackup, serializeBackup, accountInsertFromBackup, installmentPlanInsertFromBackup, recurringRuleInsertFromBackup } from '@/src/lib/backup';
import { toTransactionsCsv } from '@/src/lib/csv';
import { toUserMessage } from '@/src/lib/errors';
import { useDatabase } from '@/src/features/bootstrap/DatabaseContext';
import { BIOMETRIC_SETTING_KEY } from '@/src/features/bootstrap/useBiometricGate';
import { useTrashSummary } from '@/src/features/trash/useTrashSummary';
import {
  accounts,
  categories,
  installmentItems,
  installmentPlans,
  recurringRules,
  transactionSplits,
  transactions,
} from '@/src/db/schema';

function toDate(value: string): Date {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    throw new Error(`Geçersiz yedek tarihi: ${value}`);
  }
  return date;
}

/** Dosya adı UTC değil cihazın yerel tarih-saatiyle oluşturulur. */
function timestampedName(prefix: string, extension: string): string {
  return `${prefix}-${format(new Date(), 'yyyy-MM-dd-HHmm')}.${extension}`;
}

export default function AyarlarEkrani() {
  const db = useDatabase();
  const router = useRouter();
  const { count: trashCount } = useTrashSummary();
  const [busy, setBusy] = useState(false);
  const [biometricEnabled, setBiometricEnabled] = useState(true);
  const [enrolledLevel, setEnrolledLevel] = useState<SecurityLevel | null>(null);
  const { theme, preference, setPreference } = useTheme();

  useEffect(() => {
    void SecureStore.getItemAsync(BIOMETRIC_SETTING_KEY).then((value) => {
      if (value != null) setBiometricEnabled(value !== 'false');
    });
    void LocalAuthentication.getEnrolledLevelAsync()
      .then(setEnrolledLevel)
      .catch(() => setEnrolledLevel(null));
  }, []);

  const { data: accountRows } = useLiveQuery(db.select().from(accounts), [db]);
  const { data: categoryRows } = useLiveQuery(db.select().from(categories), [db]);
  const { data: transactionRows } = useLiveQuery(db.select().from(transactions), [db]);
  const { data: splitRows } = useLiveQuery(db.select().from(transactionSplits), [db]);
  const { data: planRows } = useLiveQuery(db.select().from(installmentPlans), [db]);
  const { data: itemRows } = useLiveQuery(db.select().from(installmentItems), [db]);
  const { data: recurringRuleRows } = useLiveQuery(db.select().from(recurringRules), [db]);

  async function shareText(prefix: string, text: string, extension: string, mimeType: string) {
    const file = new File(Paths.cache, timestampedName(prefix, extension));
    await file.write(text);
    await Sharing.shareAsync(file.uri, { mimeType, dialogTitle: 'Harcama Takip dışa aktarma' });
  }

  async function handleBackup() {
    setBusy(true);
    try {
      const snapshot = serializeBackup({
        accounts: accountRows ?? [],
        categories: categoryRows ?? [],
        transactions: transactionRows ?? [],
        transactionSplits: splitRows ?? [],
        installmentPlans: planRows ?? [],
        installmentItems: itemRows ?? [],
        recurringRules: recurringRuleRows ?? [],
      });
      await shareText('harcama-takip', JSON.stringify(snapshot, null, 2), 'json', 'application/json');
    } catch (cause) {
      Alert.alert('Yedek alınamadı', toUserMessage(cause));
    } finally {
      setBusy(false);
    }
  }

  async function handleCsv() {
    setBusy(true);
    try {
      const accountNames = new Map((accountRows ?? []).map((account) => [account.id, account.name]));
      const categoryNames = new Map((categoryRows ?? []).map((category) => [category.id, category.name]));
      const rows = (transactionRows ?? []).map((transaction) => ({
        date: transaction.date,
        type: transaction.type,
        account: accountNames.get(transaction.accountId) ?? 'Bilinmeyen hesap',
        toAccount: transaction.toAccountId
          ? (accountNames.get(transaction.toAccountId) ?? 'Bilinmeyen hesap')
          : null,
        category: transaction.categoryId ? (categoryNames.get(transaction.categoryId) ?? null) : null,
        amountMinor: transaction.amountMinor,
        note: transaction.note,
      }));
      await shareText('harcama-takip-islemler', toTransactionsCsv(rows), 'csv', 'text/csv');
    } catch (cause) {
      Alert.alert('CSV oluşturulamadı', toUserMessage(cause));
    } finally {
      setBusy(false);
    }
  }

  async function handleRestore() {
    setBusy(true);
    try {
      const picked = await DocumentPicker.getDocumentAsync({
        type: ['application/json', 'text/plain'],
        copyToCacheDirectory: true,
        multiple: false,
      });
      if (picked.canceled || !picked.assets?.[0]) return;

      const source = new File(picked.assets[0].uri);
      const snapshot = parseBackup(await source.text());

      const confirmed = await new Promise<boolean>((resolve) => {
        Alert.alert(
          'Veriler geri yüklenecek',
          'Mevcut tüm veriler silinecek. Bu işlem geri alınamaz. Devam edilsin mi?',
          [
            { text: 'Vazgeç', style: 'cancel', onPress: () => resolve(false) },
            { text: 'Evet, geri yükle', style: 'destructive', onPress: () => resolve(true) },
          ],
        );
      });
      if (!confirmed) return;

      await db.$client.withTransactionAsync(async () => {
        // Tüm tablolar tek transaction'da temizlenir; bir hata olursa hiçbiri değişmez.
        await db.delete(installmentItems);
        await db.delete(installmentPlans);
        await db.delete(transactionSplits);
        await db.delete(transactions);
        await db.delete(recurringRules);
        await db.delete(categories);
        await db.delete(accounts);

        if (snapshot.accounts.length > 0) await db.insert(accounts).values(
          snapshot.accounts.map(accountInsertFromBackup),
        );
        if (snapshot.categories.length > 0) await db.insert(categories).values(
          snapshot.categories.map((row) => ({
            id: row.id,
            name: row.name,
            kind: row.kind,
            parentId: row.parentId,
            icon: row.icon,
            color: row.color,
            currency: row.currency,
            createdAt: toDate(row.createdAt),
            updatedAt: toDate(row.updatedAt),
            deletedAt: row.deletedAt ? toDate(row.deletedAt) : null,
          })),
        );
        if (snapshot.recurringRules.length > 0) await db.insert(recurringRules).values(
          snapshot.recurringRules.map(recurringRuleInsertFromBackup),
        );
        if (snapshot.transactions.length > 0) await db.insert(transactions).values(
          snapshot.transactions.map((row) => ({
            id: row.id,
            type: row.type,
            accountId: row.accountId,
            toAccountId: row.toAccountId,
            amountMinor: row.amountMinor,
            categoryId: row.categoryId,
            date: toDate(row.date),
            note: row.note,
            debtKind: row.debtKind ?? null,
            installmentPlanId: row.installmentPlanId,
            parentTransactionId: row.parentTransactionId ?? null,
            recurringRuleId: row.recurringRuleId ?? null,
            currency: row.currency,
            createdAt: toDate(row.createdAt),
            updatedAt: toDate(row.updatedAt),
            deletedAt: row.deletedAt ? toDate(row.deletedAt) : null,
          })),
        );
        if (snapshot.transactionSplits.length > 0) await db.insert(transactionSplits).values(
          snapshot.transactionSplits.map((row) => ({
            id: row.id,
            transactionId: row.transactionId,
            categoryId: row.categoryId,
            amountMinor: row.amountMinor,
            note: row.note,
            currency: row.currency,
            createdAt: toDate(row.createdAt),
            updatedAt: toDate(row.updatedAt),
            deletedAt: row.deletedAt ? toDate(row.deletedAt) : null,
          })),
        );
        if (snapshot.installmentPlans.length > 0) await db.insert(installmentPlans).values(
          snapshot.installmentPlans.map(installmentPlanInsertFromBackup),
        );
        if (snapshot.installmentItems.length > 0) await db.insert(installmentItems).values(
          snapshot.installmentItems.map((row) => ({
            id: row.id,
            planId: row.planId,
            seq: row.seq,
            amountMinor: row.amountMinor,
            interestMinor: row.interestMinor,
            statementDate: toDate(row.statementDate),
            currency: row.currency,
            createdAt: toDate(row.createdAt),
            updatedAt: toDate(row.updatedAt),
            deletedAt: row.deletedAt ? toDate(row.deletedAt) : null,
          })),
        );
      });
      Alert.alert('Tamam', 'Yedek başarıyla geri yüklendi.');
    } catch (cause) {
      Alert.alert('Geri yükleme başarısız', toUserMessage(cause));
    } finally {
      setBusy(false);
    }
  }

  async function toggleBiometric(value: boolean) {
    setBiometricEnabled(value);
    try {
      await SecureStore.setItemAsync(BIOMETRIC_SETTING_KEY, value ? 'true' : 'false');
    } catch (cause) {
      setBiometricEnabled(!value);
      Alert.alert('Ayar kaydedilemedi', toUserMessage(cause));
    }
  }

  async function handleAppearanceChange(value: string) {
    await setPreference(value as 'light' | 'dark' | 'system');
  }

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: theme.colors.background }}
      contentContainerStyle={[styles.container, { backgroundColor: theme.colors.background }]}>
      {busy ? <ActivityIndicator color={theme.colors.primary} /> : null}
      <Text style={[styles.heading, { color: theme.colors.text }]}>Görünüm</Text>
      <SegmentedControl
        options={['Sistem', 'Açık', 'Karanlık']}
        value={preference === 'system' ? 'Sistem' : preference === 'dark' ? 'Karanlık' : 'Açık'}
        onChange={(value) =>
          value === 'Sistem' ? handleAppearanceChange('system') : value === 'Karanlık' ? handleAppearanceChange('dark') : handleAppearanceChange('light')
        }
      />
      <Text style={[styles.hint, { color: theme.colors.textMuted }]}>
        Sistem seçildiğinde telefonun ekran temasını takip eder.
      </Text>

      <Text style={[styles.heading, { color: theme.colors.text }]}>Güvenlik</Text>
      <View style={[styles.toggleRow, { borderBottomWidth: 1, borderBottomColor: theme.colors.border }]}>
        <Text style={[styles.label, { color: theme.colors.text }]}>Uygulama kilidi</Text>
        <Switch
          value={biometricEnabled}
          onValueChange={(value) => void toggleBiometric(value)}
          trackColor={{ false: theme.colors.border, true: theme.colors.primary }}
        />
      </View>
      <Text style={[styles.hint, { color: theme.colors.textMuted }]}>
        Açılışta parmak izi, yüz tanıma veya telefonun ekran kilidi (PIN, desen, şifre) istenir.
        Değişiklik bir sonraki açılışta geçerli olur.
      </Text>
      {biometricEnabled && enrolledLevel === SecurityLevel.NONE ? (
        <Text style={[styles.warning, { color: theme.colors.danger }]}>Telefonunuzda ekran kilidi yok; kilit çalışmaz.</Text>
      ) : null}

      <Text style={[styles.heading, { color: theme.colors.text }]}>Veriler</Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Silinenler (${trashCount})`}
        onPress={() => router.push('/trash')}
        style={styles.linkRow}>
        <Text style={[styles.label, { color: theme.colors.text }]}>Silinenler ({trashCount})</Text>
        <Ionicons name="chevron-forward-outline" size={20} color={theme.colors.textMuted} />
      </Pressable>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Kategoriler"
        onPress={() => router.push('/categories')}
        style={[styles.linkRow, { borderBottomWidth: 1, borderBottomColor: theme.colors.border }]}>
        <Text style={[styles.label, { color: theme.colors.text }]}>Kategoriler</Text>
        <Ionicons name="chevron-forward-outline" size={20} color={theme.colors.textMuted} />
      </Pressable>

      <Text style={[styles.heading, { color: theme.colors.text }]}>Yedekleme</Text>
      <AppButton title="Yedek al (JSON)" disabled={busy} onPress={() => void handleBackup()} />
      <AppButton
        title="Yedekten geri yükle"
        disabled={busy}
        onPress={() => void handleRestore()}
      />
      <AppButton title="CSV dışa aktar" disabled={busy} onPress={() => void handleCsv()} />
      <Text style={[styles.hint, { color: theme.colors.textMuted }]}>
        Yedek dosyasını Drive gibi bir yerde saklayın. Geri yükleme tüm mevcut verileri değiştirir.
      </Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: 16, gap: 10 },
  heading: { fontSize: 18, fontWeight: '700', marginTop: 12 },
  label: { fontSize: 15, fontWeight: '600' },
  toggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 8,
  },
  linkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 12,
  },
  hint: { fontSize: 12 },
  warning: { fontSize: 12, fontWeight: '600' },
});
