import { Ionicons } from '@expo/vector-icons';
import { useLiveQuery } from 'drizzle-orm/expo-sqlite';
import { isNull } from 'drizzle-orm';
import { format, parseISO } from 'date-fns';
import { tr } from 'date-fns/locale';
import { useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';

import AppButton from '@/src/components/AppButton';
import { Card } from '@/src/components/Card';
import { ListRow } from '@/src/components/ListRow';
import { MoneyText } from '@/src/components/MoneyText';
import { SectionHeader } from '@/src/components/SectionHeader';
import FloatingAddButton from '@/src/features/common/FloatingAddButton';
import MonthPicker from '@/src/features/common/MonthPicker';
import { selectableAccountsQuery } from '@/src/db/repositories/accounts';
import {
  accounts as accountsTable,
  categories as categoriesTable,
  installmentItems,
  installmentPlans,
  transactionSplits,
  transactions as transactionsTable,
} from '@/src/db/schema';
import { installmentDisplay } from '@/src/domain/installments';
import { formatTRYInput } from '@/src/domain/money';
import { useDatabase } from '@/src/features/bootstrap/DatabaseContext';
import { splitCashback } from '@/src/features/transactions/cashback';
import { confirmDeleteTransaction } from '@/src/features/transactions/confirmDeleteTransaction';
import { transferDisplayPrefix } from '@/src/features/transactions/transferDisplay';
import {
  buildSplitCategoryNames,
  transactionTitle,
} from '@/src/features/transactions/transactionTitle';
import { useTheme } from '@/src/theme';

type Group = { date: string; label: string; items: typeof transactionsTable.$inferSelect[] };

export default function IslemlerEkrani() {
  const { theme } = useTheme();
  const db = useDatabase();
  const router = useRouter();
  const [month, setMonth] = useState(() => format(new Date(), 'yyyy-MM'));
  const [accountFilter, setAccountFilter] = useState<string | null>(null);

  const { data: transactionRows } = useLiveQuery(
    db.select().from(transactionsTable).where(isNull(transactionsTable.deletedAt)),
    [db],
  );
  const { data: accountRows } = useLiveQuery(selectableAccountsQuery(db), [db]);
  const { data: allAccountRows } = useLiveQuery(
    db.select().from(accountsTable).where(isNull(accountsTable.deletedAt)),
    [db],
  );
  const { data: categoryRows } = useLiveQuery(
    db.select().from(categoriesTable).where(isNull(categoriesTable.deletedAt)),
    [db],
  );
  const { data: planRows } = useLiveQuery(
    db.select().from(installmentPlans).where(isNull(installmentPlans.deletedAt)),
    [db],
  );
  const { data: splitRows } = useLiveQuery(
    db.select().from(transactionSplits).where(isNull(transactionSplits.deletedAt)),
    [db],
  );
  const { data: installmentRows } = useLiveQuery(
    db.select().from(installmentItems).where(isNull(installmentItems.deletedAt)),
    [db],
  );

  const accountName = useMemo(
    () => new Map((allAccountRows ?? []).map((account) => [account.id, account.name])),
    [allAccountRows],
  );
  const personIds = useMemo(
    () => new Set((allAccountRows ?? []).filter((account) => account.type === 'person').map((account) => account.id)),
    [allAccountRows],
  );
  const categoryName = useMemo(
    () => new Map((categoryRows ?? []).map((category) => [category.id, category.name])),
    [categoryRows],
  );
  const planById = useMemo(
    () => new Map((planRows ?? []).map((plan) => [plan.id, plan])),
    [planRows],
  );
  const splitCategories = useMemo(
    () => buildSplitCategoryNames(splitRows ?? [], categoryName),
    [splitRows, categoryName],
  );
  const itemsByPlan = useMemo(() => {
    const grouped = new Map<string, { amountMinor: number; interestMinor: number }[]>();
    for (const item of installmentRows ?? []) {
      const items = grouped.get(item.planId) ?? [];
      items.push({ amountMinor: item.amountMinor, interestMinor: item.interestMinor });
      grouped.set(item.planId, items);
    }
    return grouped;
  }, [installmentRows]);
  // Nakit iade satırları listeye girmez; ana giderin içinde gösterilir.
  const { visible: visibleTransactions, cashbackByParent } = useMemo(
    () => splitCashback(transactionRows ?? []),
    [transactionRows],
  );

  const groups = useMemo<Group[]>(() => {
    const matching = visibleTransactions
      .filter((transaction) => {
        const date =
          typeof transaction.date === 'string' ? parseISO(transaction.date) : transaction.date;
        if (format(date, 'yyyy-MM') !== month) return false;
        if (!accountFilter) return true;
        return (
          transaction.accountId === accountFilter || transaction.toAccountId === accountFilter
        );
      })
      .sort((left, right) => right.date.getTime() - left.date.getTime());

    const byDay = new Map<string, Group>();
    for (const transaction of matching) {
      const date =
        typeof transaction.date === 'string' ? parseISO(transaction.date) : transaction.date;
      const key = format(date, 'yyyy-MM-dd');
      const group =
        byDay.get(key) ??
        { date: key, label: format(date, 'd MMMM yyyy', { locale: tr }), items: [] };
      group.items.push(transaction);
      byDay.set(key, group);
    }
    return [...byDay.values()];
  }, [visibleTransactions, month, accountFilter]);

  return (
    <View style={[styles.screen, { backgroundColor: theme.colors.background }]}>
      <View style={[styles.filters, { backgroundColor: theme.colors.surface, borderBottomColor: theme.colors.border }]}>
        <MonthPicker month={month} onChange={setMonth} />
        <View style={styles.row}>
          <AppButton
            title="Tüm hesaplar"
            selected={accountFilter == null}
            onPress={() => setAccountFilter(null)}
          />
          {(accountRows ?? []).map((account) => (
            <AppButton
              key={account.id}
              title={account.name}
              selected={accountFilter === account.id}
              onPress={() => setAccountFilter(account.id)}
            />
          ))}
        </View>
      </View>

      <FlatList
        data={groups}
        keyExtractor={(group) => group.date}
        contentContainerStyle={styles.list}
        renderItem={({ item: group }) => (
          <View>
            <SectionHeader title={group.label} />
            <Card>
              {group.items.map((transaction, index) => {
                const isTransfer = transaction.type === 'transfer';
                const plan = transaction.installmentPlanId
                  ? planById.get(transaction.installmentPlanId)
                  : null;
                const installment = plan
                  ? installmentDisplay(itemsByPlan.get(plan.id) ?? [], plan)
                  : null;
                const source = accountName.get(transaction.accountId) ?? 'Bilinmeyen hesap';
                const target = transaction.toAccountId
                  ? (accountName.get(transaction.toAccountId) ?? '?')
                  : '?';
                const cashback = cashbackByParent.get(transaction.id) ?? null;
                const category = transactionTitle(
                  transaction,
                  accountName,
                  categoryName,
                  splitCategories,
                  personIds,
                );
                const transferRoute = `${source} → ${target}`;
                // Başlık zaten rota ise tekrar etmeyelim; borç hareketlerinin görünümü de korunur.
                const transferSubtitle =
                  transaction.debtKind || category === transferRoute ? 'Transfer' : transferRoute;
                const transferPrefix = transferDisplayPrefix(transaction, accountFilter);
                const isLast = index === group.items.length - 1;

              return (
                <ListRow
                  key={transaction.id}
                  title={category}
                  subtitle={
                    <>
                      <Text style={[styles.meta, { color: theme.colors.textMuted }]}>
                        {isTransfer ? transferSubtitle : source}
                        {installment
                          ? ` · ${formatTRYInput(installment.amountMinor)} × ${installment.count}${
                              installment.hasInterest ? ' (+vade farkı)' : ''
                            }`
                          : plan
                          ? ` · ${plan.count} taksit`
                          : ''}
                        {splitCategories.has(transaction.id) ? ' · Bölünmüş' : ''}
                        {transaction.recurringRuleId ? ' · Tekrarlayan' : ''}
                      </Text>
                      {transaction.note ? <Text style={[styles.note, { color: theme.colors.textMuted }]}>{transaction.note}</Text> : null}
                    </>
                  }
                  value={
                    <>
                      <View style={styles.amountColumn}>
                        <MoneyText
                          amountMinor={transaction.amountMinor}
                          tone={isTransfer ? 'neutral' : transaction.type === 'income' ? 'income' : 'expense'}
                          prefix={isTransfer ? transferPrefix : transaction.type === 'income' ? '+' : '−'}
                          size="md"
                        />
                        {cashback ? (
                          <View style={styles.cashbackLine}>
                            <MoneyText
                              amountMinor={cashback.amountMinor}
                              tone="income"
                              prefix="+"
                              size="sm"
                            />
                            <Text style={[styles.cashbackSuffix, { color: theme.colors.income }]}>
                              {' '}iade
                            </Text>
                          </View>
                        ) : null}
                      </View>
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel="İşlemi sil"
                        hitSlop={8}
                        onPress={() => confirmDeleteTransaction(db, transaction.id)}
                        style={styles.deleteButton}>
                        <Ionicons name="trash-outline" size={18} color={theme.colors.textMuted} />
                      </Pressable>
                    </>
                  }
                  onPress={() =>
                    router.push({ pathname: '/transaction/[id]', params: { id: transaction.id } })
                  }
                  onLongPress={() => confirmDeleteTransaction(db, transaction.id)}
                  last={isLast}
                />
              );
              })}
            </Card>
          </View>
        )}
        ListEmptyComponent={<Text style={[styles.empty, { color: theme.colors.textMuted }]}>Bu ay için işlem yok.</Text>}
        ListFooterComponent={
          <Text style={[styles.hint, { color: theme.colors.textMuted }]}>Düzenlemek için işleme dokunun.</Text>
        }
      />
      <FloatingAddButton onPress={() => router.push('/transaction/new')} theme={theme} />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  filters: { padding: 16, paddingBottom: 8, gap: 8, borderBottomWidth: 1 },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  list: { padding: 16, paddingBottom: 100, gap: 12 },
  deleteButton: { padding: 4 },
  amountColumn: { alignItems: 'flex-end', gap: 2 },
  cashbackLine: { flexDirection: 'row', alignItems: 'baseline' },
  cashbackSuffix: { fontSize: 12, fontWeight: '600' },
  hint: { fontSize: 12, textAlign: 'center', marginTop: 12 },
  meta: { fontSize: 12 },
  note: { fontSize: 12 },
  empty: { textAlign: 'center', marginTop: 40 },
});