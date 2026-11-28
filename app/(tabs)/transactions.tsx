import { Ionicons } from '@expo/vector-icons';
import { useLiveQuery } from 'drizzle-orm/expo-sqlite';
import { isNull } from 'drizzle-orm';
import { format, parseISO } from 'date-fns';
import { tr } from 'date-fns/locale';
import { useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';

import AppButton from '@/src/components/AppButton';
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
import { formatTRY, formatTRYInput } from '@/src/domain/money';
import { useDatabase } from '@/src/features/bootstrap/DatabaseContext';
import { confirmDeleteTransaction } from '@/src/features/transactions/confirmDeleteTransaction';
import {
  buildSplitCategoryNames,
  transactionTitle,
} from '@/src/features/transactions/transactionTitle';

type Group = { date: string; label: string; items: typeof transactionsTable.$inferSelect[] };

export default function IslemlerEkrani() {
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

  const groups = useMemo<Group[]>(() => {
    const matching = (transactionRows ?? [])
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
  }, [transactionRows, month, accountFilter]);

  return (
    <View style={styles.screen}>
      <View style={styles.filters}>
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
            <Text style={styles.dayHeading}>{group.label}</Text>
            {group.items.map((transaction) => {
              const isTransfer = transaction.type === 'transfer';
              const plan = transaction.installmentPlanId
                ? planById.get(transaction.installmentPlanId)
                : null;
              const installment = plan
                ? installmentDisplay(itemsByPlan.get(plan.id) ?? [], plan)
                : null;
              const source = accountName.get(transaction.accountId) ?? 'Bilinmeyen hesap';
              const category = transactionTitle(
                transaction,
                accountName,
                categoryName,
                splitCategories,
                personIds,
              );

              return (
                <View key={transaction.id} style={styles.transaction}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`${category} işlemini düzenle`}
                    onPress={() =>
                      router.push({ pathname: '/transaction/[id]', params: { id: transaction.id } })
                    }
                    onLongPress={() => confirmDeleteTransaction(db, transaction.id)}
                    delayLongPress={500}
                    style={styles.transactionMain}>
                    <View style={styles.transactionText}>
                      <Text style={styles.category}>{category}</Text>
                      <Text style={styles.meta}>
                        {isTransfer ? 'Transfer' : source}
                        {installment
                          ? ` · ${formatTRYInput(installment.amountMinor)} × ${installment.count}${
                              installment.hasInterest ? ' (+vade farkı)' : ''
                            }`
                          : plan
                            ? ` · ${plan.count} taksit`
                            : ''}
                        {splitCategories.has(transaction.id) ? ' · Bölünmüş' : ''}
                      </Text>
                      {transaction.note ? <Text style={styles.note}>{transaction.note}</Text> : null}
                    </View>
                    <Text
                      style={[
                        styles.amount,
                        transaction.type === 'expense' && styles.expense,
                        transaction.type === 'income' && styles.income,
                        isTransfer && styles.transfer,
                      ]}>
                      {isTransfer ? '' : transaction.type === 'income' ? '+' : '-'}
                      {formatTRY(transaction.amountMinor)}
                    </Text>
                  </Pressable>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="İşlemi sil"
                    hitSlop={8}
                    onPress={() => confirmDeleteTransaction(db, transaction.id)}
                    style={styles.deleteButton}>
                    <Ionicons name="trash-outline" size={18} color="#b91c1c" />
                  </Pressable>
                </View>
              );
            })}
          </View>
        )}
        ListEmptyComponent={<Text style={styles.empty}>Bu ay için işlem yok.</Text>}
        ListFooterComponent={
          <Text style={styles.hint}>Düzenlemek için işleme dokunun.</Text>
        }
      />
      <FloatingAddButton onPress={() => router.push('/transaction/new')} />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#ffffff' },
  filters: { padding: 16, paddingBottom: 8, gap: 8, borderBottomWidth: 1, borderBottomColor: '#e5e7eb' },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  list: { padding: 16, paddingBottom: 100 },
  dayHeading: { fontSize: 14, fontWeight: '700', color: '#374151', marginTop: 10, marginBottom: 4 },
  transaction: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#f3f4f6',
    gap: 8,
  },
  transactionMain: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8 },
  transactionText: { flex: 1 },
  deleteButton: { padding: 6 },
  hint: { fontSize: 12, color: '#6b7280', textAlign: 'center', marginTop: 12 },
  category: { fontSize: 15, fontWeight: '600' },
  meta: { fontSize: 12, color: '#6b7280' },
  note: { fontSize: 12, color: '#9ca3af' },
  amount: { fontSize: 15, fontWeight: '700' },
  expense: { color: '#b91c1c' },
  income: { color: '#15803d' },
  transfer: { color: '#6b7280' },
  empty: { textAlign: 'center', color: '#6b7280', marginTop: 40 },
});
