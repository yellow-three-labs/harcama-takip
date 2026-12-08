import { Ionicons } from '@expo/vector-icons';
import { useLiveQuery } from 'drizzle-orm/expo-sqlite';
import { isNull } from 'drizzle-orm';
import { format } from 'date-fns';
import { tr } from 'date-fns/locale';
import { useNavigation, useRouter } from 'expo-router';
import { useLayoutEffect, useMemo } from 'react';
import {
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
import { SectionHeader } from '@/src/components/SectionHeader';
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
import { useRefundEntries } from '@/src/features/transactions/useRefundEntries';
import { useDatabase } from '@/src/features/bootstrap/DatabaseContext';
import { useTheme } from '@/src/theme';

const ACCOUNT_ICONS = {
  cash: 'cash-outline',
  bank: 'business-outline',
  credit_card: 'card-outline',
  person: 'person-outline',
} as const;

export default function OzetEkrani() {
  const { theme } = useTheme();
  const db = useDatabase();
  const router = useRouter();
  const navigation = useNavigation();

  useLayoutEffect(() => {
    navigation.setOptions({
      headerRight: () => (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Daha fazla"
          onPress={() => router.push('/more')}
          style={({ pressed }) => [styles.gear, pressed && styles.pressed]}>
          <Ionicons name="ellipsis-horizontal-circle-outline" size={26} color={theme.colors.text} />
        </Pressable>
      ),
    });
  }, [navigation, router, theme.colors.text]);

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
  const refundEntries = useRefundEntries();
  const ledgerEntries = [...entries, ...refundEntries];
  const activeAccounts = accountRows ?? [];
  const totals = monthlyTotals(ledgerEntries, format(new Date(), 'yyyy-MM'), installmentRows ?? []);
  const debts = summarizeDebts(peopleRows ?? [], entries);
  const statements = useCardStatements(activeAccounts);
  const netWorth = computeNetWorth(activeAccounts, ledgerEntries, {
    receivableMinor: debts.receivableMinor,
    payableMinor: debts.payableMinor,
  });
  const monthDeltaMinor = totals.incomeMinor - totals.expenseMinor;

  const monthLabel = useMemo(
    () => format(new Date(), 'MMMM yyyy', { locale: tr }),
    []
  );

  if (activeAccounts.length === 0) {
    return (
      <View style={[styles.screen, { backgroundColor: theme.colors.background }]}>
        <ScrollView
          style={{ flex: 1, backgroundColor: theme.colors.background }}
          contentContainerStyle={styles.container}>
          <Card>
            <Text style={[styles.statusTitle, { color: theme.colors.textMuted }]}>Durumum</Text>
            <Text style={[styles.empty, { color: theme.colors.textMuted }]}>Henüz hesap yok — durumunuzu görmek için hesap ekleyin.</Text>
            <AppButton title="Hesap ekle" primary onPress={() => router.push('/(tabs)/accounts')} />
          </Card>
        </ScrollView>
      </View>
    );
  }

  return (
    <View style={[styles.screen, { backgroundColor: theme.colors.background }]}>
      <ScrollView
        style={{ flex: 1, backgroundColor: theme.colors.background }}
        contentContainerStyle={styles.container}>
        {/* Durumum kartı */}
        <Card>
          <Text style={[styles.statusTitle, { color: theme.colors.textMuted }]}>Durumum</Text>
          <MoneyText amountMinor={netWorth.netMinor} tone="auto" size="display" />
          <Text
            style={[
              styles.statusLabel,
              netWorth.netMinor >= 0
                ? { color: theme.colors.income, backgroundColor: theme.colors.incomeSoft }
                : { color: theme.colors.expense, backgroundColor: theme.colors.expenseSoft },
            ]}>
            {netWorth.netMinor >= 0 ? 'Paranız var' : 'Eksidesiniz'}
          </Text>
          <View style={styles.detailRow}>
            <Text style={[styles.detailLabel, { color: theme.colors.text }]}>Nakit + banka</Text>
            <MoneyText amountMinor={netWorth.assetsMinor} tone="neutral" size="md" />
          </View>
          {netWorth.cardDebtMinor > 0 ? (
            <View style={styles.detailRow}>
              <Text style={[styles.detailLabel, { color: theme.colors.text }]}>Kart borcu</Text>
              <MoneyText amountMinor={-netWorth.cardDebtMinor} tone="expense" size="md" />
            </View>
          ) : null}
          {netWorth.receivableMinor > 0 ? (
            <View style={styles.detailRow}>
              <Text style={[styles.detailLabel, { color: theme.colors.text }]}>Alacaklarım</Text>
              <MoneyText amountMinor={netWorth.receivableMinor} tone="income" size="md" />
            </View>
          ) : null}
          {netWorth.payableMinor > 0 ? (
            <View style={styles.detailRow}>
              <Text style={[styles.detailLabel, { color: theme.colors.text }]}>Borçlarım</Text>
              <MoneyText amountMinor={-netWorth.payableMinor} tone="expense" size="md" />
            </View>
          ) : null}
        </Card>

        {/* Ay etiketi */}
        <View style={[styles.monthBadge, { backgroundColor: theme.colors.primarySoft }]}>
          <Text style={[styles.monthBadgeText, { color: theme.colors.primary }]}>{monthLabel}</Text>
        </View>

        {/* Gelir / Gider yan yana */}
        <View style={styles.incomeExpenseRow}>
          <View style={[styles.incomeExpenseBox, { backgroundColor: theme.colors.incomeSoft }]}>
            <View style={styles.incomeExpenseIcon}>
              <Ionicons name="arrow-down-outline" size={22} color={theme.colors.income} />
            </View>
            <Text style={[styles.incomeExpenseLabel, { color: theme.colors.income }]}>Gelir</Text>
            <MoneyText amountMinor={totals.incomeMinor} tone="income" size="md" />
          </View>
          <View style={[styles.incomeExpenseBox, { backgroundColor: theme.colors.expenseSoft }]}>
            <View style={styles.incomeExpenseIcon}>
              <Ionicons name="arrow-up-outline" size={22} color={theme.colors.expense} />
            </View>
            <Text style={[styles.incomeExpenseLabel, { color: theme.colors.expense }]}>Gider</Text>
            <MoneyText amountMinor={totals.expenseMinor} tone="expense" size="md" />
          </View>
        </View>

        {/* Borçlar kartı */}
        <Card style={styles.debtCard}>
          <ListRow
            left={<Ionicons name="people-outline" size={22} color={theme.colors.primary} />}
            title="Borçlar"
            subtitle={`Alacak ${formatTRY(debts.receivableMinor)} · Borç ${formatTRY(debts.payableMinor)}`}
            onPress={() => router.push('/debts')}
          />
        </Card>

        {/* Hesaplar */}
        <SectionHeader title="Hesaplar" />
        <Card>
          {activeAccounts.map((account, index) => {
            const statement = account.type === 'credit_card' ? statements.get(account.id) : null;
            const balance = computeBalance(account.openingBalanceMinor, ledgerEntries, account.id);
            const iconName = ACCOUNT_ICONS[account.type] ?? 'wallet-outline';
            return (
              <View key={account.id} style={styles.accountRowContainer}>
                <ListRow
                  left={<Ionicons name={iconName} size={22} color={theme.colors.primary} />}
                  title={account.name}
                  subtitle={account.type === 'credit_card' ? 'Kredi kartı' : account.type === 'bank' ? 'Banka' : 'Nakit'}
                  value={<MoneyText amountMinor={balance} tone="signed" size="md" />}
                  last={index === activeAccounts.length - 1}
                />
                {statement ? (
                  <CardStatementLines statement={statement} theme={theme} />
                ) : null}
              </View>
            );
          })}
        </Card>
      </ScrollView>
      <FloatingAddButton onPress={() => router.push('/transaction/new')} theme={theme} />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  container: { padding: 16, paddingBottom: 100, gap: 16 },
  monthBadge: {
    alignSelf: 'flex-start',
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 4,
  },
  monthBadgeText: { fontSize: 13, fontWeight: '700' },
  statusTitle: { fontSize: 15, fontWeight: '600' },
  statusLabel: {
    alignSelf: 'flex-start',
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
    fontSize: 13,
    fontWeight: '600',
  },
  detailRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 4,
  },
  detailLabel: { fontSize: 14, fontWeight: '500' },
  incomeExpenseRow: { flexDirection: 'row', gap: 12 },
  incomeExpenseBox: {
    flex: 1,
    borderRadius: 12,
    padding: 16,
    alignItems: 'center',
    gap: 8,
  },
  incomeExpenseIcon: { padding: 2 },
  incomeExpenseLabel: { fontSize: 13, fontWeight: '600', textTransform: 'uppercase' },
  debtCard: { padding: 0 },
  accountRowContainer: { gap: 0 },
  gear: { padding: 8 },
  pressed: { opacity: 0.6 },
  empty: { fontSize: 14, fontStyle: 'italic', textAlign: 'center', paddingVertical: 8 },
});