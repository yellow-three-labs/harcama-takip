import { Ionicons } from '@expo/vector-icons';
import { useLiveQuery } from 'drizzle-orm/expo-sqlite';
import { isNull } from 'drizzle-orm';
import { format } from 'date-fns';
import { tr } from 'date-fns/locale';
import { useNavigation, useRouter } from 'expo-router';
import { useLayoutEffect } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import AppButton from '@/src/components/AppButton';
import FloatingAddButton from '@/src/features/common/FloatingAddButton';
import { activeMoneyAccountsQuery, peopleQuery } from '@/src/db/repositories/accounts';
import { installmentItems, transactions } from '@/src/db/schema';
import { computeBalance } from '@/src/domain/balance';
import { summarizeDebts } from '@/src/domain/debts';
import { formatTRY } from '@/src/domain/money';
import { computeNetWorth } from '@/src/domain/netWorth';
import { monthlyTotals } from '@/src/domain/reports';
import CardStatementLines from '@/src/features/cards/CardStatementLines';
import { useCardStatements } from '@/src/features/cards/useCardStatements';
import { useDatabase } from '@/src/features/bootstrap/DatabaseContext';

const TYPE_LABELS = {
  cash: 'Nakit',
  bank: 'Banka',
  credit_card: 'Kredi kartı',
  person: 'Kişi',
} as const;

export default function OzetEkrani() {
  const db = useDatabase();
  const router = useRouter();
  const navigation = useNavigation();

  useLayoutEffect(() => {
    navigation.setOptions({
      headerRight: () => (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Ayarlar"
          onPress={() => router.push('/settings')}
          style={({ pressed }) => [styles.gear, pressed && styles.pressed]}>
          <Ionicons name="settings-outline" size={22} color="#2563eb" />
        </Pressable>
      ),
    });
  }, [navigation, router]);

  const { data: accountRows } = useLiveQuery(activeMoneyAccountsQuery(db), [db]);
  const { data: peopleRows } = useLiveQuery(peopleQuery(db), [db]);
  const { data: transactionRows } = useLiveQuery(
    db.select().from(transactions).where(isNull(transactions.deletedAt)),
    [db],
  );
  const { data: installmentRows } = useLiveQuery(
    db.select().from(installmentItems).where(isNull(installmentItems.deletedAt)),
    [db],
  );

  const entries = transactionRows ?? [];
  const activeAccounts = accountRows ?? [];
  const totals = monthlyTotals(entries, format(new Date(), 'yyyy-MM'), installmentRows ?? []);
  const debts = summarizeDebts(peopleRows ?? [], entries);
  const statements = useCardStatements(activeAccounts);
  const netWorth = computeNetWorth(activeAccounts, entries);
  const monthDeltaMinor = totals.incomeMinor - totals.expenseMinor;

  return (
    <View style={styles.screen}>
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

        {activeAccounts.length === 0 ? (
          <View style={styles.statusCard}>
            <Text style={styles.statusTitle}>Durumum</Text>
            <Text style={styles.empty}>Henüz hesap yok — durumunuzu görmek için hesap ekleyin.</Text>
            <AppButton title="Hesap ekle" onPress={() => router.push('/(tabs)/accounts')} />
          </View>
        ) : (
          <View style={styles.statusCard}>
            <Text style={styles.statusTitle}>Durumum</Text>
            <Text
              style={[
                styles.statusNet,
                netWorth.netMinor >= 0 ? styles.statusPositive : styles.statusNegative,
              ]}>
              {formatTRY(netWorth.netMinor)}
            </Text>
            <Text style={netWorth.netMinor >= 0 ? styles.statusPositive : styles.statusNegative}>
              {netWorth.netMinor >= 0 ? 'Paranız var' : 'Eksidesiniz'}
            </Text>
            <Text style={styles.statusDetail}>
              Nakit + banka: {formatTRY(netWorth.assetsMinor)}
            </Text>
            {netWorth.cardDebtMinor > 0 ? (
              <Text style={styles.statusDetail}>
                Kart borcu: −{formatTRY(netWorth.cardDebtMinor)}
              </Text>
            ) : null}
            <Text style={styles.statusDetail}>
              Bu ay: {monthDeltaMinor >= 0 ? '+' : '−'}
              {formatTRY(Math.abs(monthDeltaMinor))} ({formatTRY(totals.incomeMinor)} / −
              {formatTRY(totals.expenseMinor)})
            </Text>
          </View>
        )}

        <AppButton title="İşlem ekle" primary onPress={() => router.push('/transaction/new')} />

        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Borçlar"
          onPress={() => router.push('/debts')}
          style={({ pressed }) => [styles.debtCard, pressed && styles.pressed]}>
          <Text style={styles.debtTitle}>Borçlar</Text>
          <Text>
            Alacaklarım {formatTRY(debts.receivableMinor)} · Borçlarım {formatTRY(debts.payableMinor)}
          </Text>
        </Pressable>

        <Text style={styles.heading}>Hesaplar</Text>
        {activeAccounts.map((account) => {
          const statement = account.type === 'credit_card' ? statements.get(account.id) : null;
          return (
            <View key={account.id} style={styles.account}>
              <View>
                <Text style={styles.accountName}>{account.name}</Text>
                <Text style={styles.accountType}>{TYPE_LABELS[account.type]}</Text>
              </View>
              <Text style={styles.balance}>
                {formatTRY(computeBalance(account.openingBalanceMinor, entries, account.id))}
              </Text>
              {statement ? (
                <CardStatementLines statement={statement} style={styles.cardDetails} />
              ) : null}
            </View>
          );
        })}
        {activeAccounts.length === 0 ? (
          <View style={styles.emptyState}>
            <Text style={styles.empty}>Henüz hesap yok. Hesaplar sekmesinden ekleyin.</Text>
            <AppButton title="Hesap ekle" onPress={() => router.push('/(tabs)/accounts')} />
          </View>
        ) : null}
      </ScrollView>
      <FloatingAddButton onPress={() => router.push('/transaction/new')} />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#ffffff' },
  container: { padding: 16, paddingBottom: 100, gap: 10 },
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
  statusCard: { padding: 14, borderRadius: 10, backgroundColor: '#f3f4f6', gap: 4 },
  statusTitle: { fontSize: 15, fontWeight: '700', color: '#1f2937' },
  statusNet: { fontSize: 24, fontWeight: '700' },
  statusPositive: { color: '#15803d', fontWeight: '600' },
  statusNegative: { color: '#b91c1c', fontWeight: '600' },
  statusDetail: { fontSize: 13, color: '#374151' },
  debtCard: { padding: 14, borderRadius: 10, backgroundColor: '#eff6ff', gap: 4 },
  debtTitle: { fontSize: 15, fontWeight: '700', color: '#1d4ed8' },
  account: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#e5e7eb',
  },
  accountName: { fontSize: 15, fontWeight: '600' },
  accountType: { fontSize: 12, color: '#6b7280' },
  balance: { fontSize: 15, fontWeight: '600' },
  cardDetails: { width: '100%', gap: 2, paddingTop: 4 },
  empty: { color: '#6b7280', fontStyle: 'italic' },
  emptyState: { gap: 8 },
  gear: { padding: 8 },
  pressed: { opacity: 0.6 },
});
