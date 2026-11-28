import { useLiveQuery } from 'drizzle-orm/expo-sqlite';
import { isNull } from 'drizzle-orm';
import { format, parseISO } from 'date-fns';
import { tr } from 'date-fns/locale';
import { useState } from 'react';
import { BarChart, PieChart } from 'react-native-gifted-charts';
import { Dimensions, ScrollView, StyleSheet, Text, View } from 'react-native';

import MonthPicker from '@/src/features/common/MonthPicker';
import {
  categories as categoriesTable,
  installmentItems,
  transactionSplits,
  transactions as transactionsTable,
} from '@/src/db/schema';
import { formatPercentTR } from '@/src/domain/format';
import { formatCompactTRY, formatTRY } from '@/src/domain/money';
import { categoryBreakdown, lastMonthsTotals } from '@/src/domain/reports';
import { useDatabase } from '@/src/features/bootstrap/DatabaseContext';
import { getBarLayout, getChartWidth, Y_AXIS_WIDTH } from '@/src/features/reports/barLayout';

const COLORS = ['#2563eb', '#dc2626', '#16a34a', '#f59e0b', '#7c3aed', '#0891b2', '#db2777', '#4b5563'];
const CHART_WIDTH = getChartWidth(Dimensions.get('window').width);
const BAR_LAYOUT = getBarLayout(CHART_WIDTH);

export default function RaporlarEkrani() {
  const db = useDatabase();
  const [month, setMonth] = useState(() => format(new Date(), 'yyyy-MM'));

  const { data: transactionRows } = useLiveQuery(
    db.select().from(transactionsTable).where(isNull(transactionsTable.deletedAt)),
    [db],
  );
  const { data: splitRows } = useLiveQuery(
    db.select().from(transactionSplits).where(isNull(transactionSplits.deletedAt)),
    [db],
  );
  const { data: categoryRows } = useLiveQuery(
    db.select().from(categoriesTable).where(isNull(categoriesTable.deletedAt)),
    [db],
  );
  const { data: installmentRows } = useLiveQuery(
    db.select().from(installmentItems).where(isNull(installmentItems.deletedAt)),
    [db],
  );

  const entries = transactionRows ?? [];
  const items = installmentRows ?? [];
  const breakdown = categoryBreakdown(entries, splitRows ?? [], month, items);
  const purchaseByPlan = new Map(
    entries
      .filter((entry) => entry.installmentPlanId)
      .map((entry) => [entry.installmentPlanId!, entry]),
  );
  const hasInstallmentInMonth =
    [...purchaseByPlan.values()].some((entry) => format(entry.date, 'yyyy-MM') === month) ||
    items.some((item) => {
      const purchase = purchaseByPlan.get(item.planId);
      return (
        purchase != null &&
        item.amountMinor > 0 &&
        format(new Date(item.statementDate), 'yyyy-MM') === month
      );
    });
  const categoryNames = new Map((categoryRows ?? []).map((category) => [category.id, category.name]));
  const pieData = breakdown.map((item, index) => ({
    value: item.amountMinor / 100,
    color: COLORS[index % COLORS.length],
  }));

  const monthly = lastMonthsTotals(entries, month, 6, items);
  const hasMonthlyData = monthly.some(
    (item) => item.incomeMinor !== 0 || item.expenseMinor !== 0,
  );
  const peakMinor = monthly.reduce(
    (peak, item) => Math.max(peak, item.incomeMinor, item.expenseMinor),
    0,
  );
  // Eksen değerleri TL; tepe noktasını yukarı doğru bin TL'ye yuvarlar.
  const maxValue = Math.max(1, Math.ceil(peakMinor / 100_000)) * 1000;
  const barData = monthly.flatMap((item) => {
    const label = format(parseISO(`${item.month}-01`), 'MMM', { locale: tr });
    return [
      { value: item.incomeMinor / 100, frontColor: '#16a34a', label },
      {
        value: item.expenseMinor / 100,
        frontColor: '#dc2626',
        spacing: BAR_LAYOUT.monthSpacing,
      },
    ];
  });

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <MonthPicker month={month} onChange={setMonth} />

      <Text style={styles.heading}>Gider kategorileri</Text>
      {pieData.length > 0 ? (
        <PieChart data={pieData} radius={110} showText={false} donut={false} />
      ) : (
        <Text style={styles.empty}>Bu ay için gider kaydı yok.</Text>
      )}
      {breakdown.map((item, index) => (
        <View key={item.categoryId ?? 'kategorisiz'} style={styles.categoryRow}>
          <View style={styles.categoryNameRow}>
            <View style={[styles.dot, { backgroundColor: COLORS[index % COLORS.length] }]} />
            <Text style={styles.categoryName}>
              {item.categoryId ? (categoryNames.get(item.categoryId) ?? 'Kategorisiz') : 'Kategorisiz'}
            </Text>
          </View>
          <Text style={styles.categoryValue}>
            {formatTRY(item.amountMinor)} · {formatPercentTR(item.percentage / 100)}
          </Text>
        </View>
      ))}
      {hasInstallmentInMonth ? (
        <Text style={styles.note}>Taksitli alışverişler aylık taksit tutarıyla sayılır.</Text>
      ) : null}

      <Text style={styles.heading}>Son 6 ay</Text>
      <View style={styles.legend}>
        <Text style={styles.legendText}>■ Gelir</Text>
        <Text style={[styles.legendText, styles.expense]}>■ Gider</Text>
      </View>
      {hasMonthlyData ? (
        <BarChart
          data={barData}
          width={BAR_LAYOUT.chartWidth}
          height={220}
          barWidth={BAR_LAYOUT.barWidth}
          spacing={BAR_LAYOUT.pairSpacing}
          initialSpacing={BAR_LAYOUT.pairSpacing}
          endSpacing={BAR_LAYOUT.pairSpacing}
          labelWidth={BAR_LAYOUT.labelWidth}
          yAxisLabelWidth={Y_AXIS_WIDTH}
          disableScroll
          maxValue={maxValue}
          noOfSections={4}
          roundedTop
          xAxisLabelTextStyle={styles.axisLabel}
          yAxisTextStyle={styles.axisLabel}
          formatYLabel={(value) => formatCompactTRY(Math.round(Number(value)) * 100)}
        />
      ) : (
        <Text style={styles.empty}>Bu dönemde veri yok</Text>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: 16, gap: 10, backgroundColor: '#ffffff' },
  heading: { fontSize: 18, fontWeight: '700', marginTop: 12 },
  categoryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#f3f4f6',
  },
  categoryNameRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  dot: { width: 10, height: 10, borderRadius: 5 },
  categoryName: { fontSize: 14 },
  categoryValue: { fontSize: 14, fontWeight: '600' },
  legend: { flexDirection: 'row', gap: 16 },
  legendText: { color: '#16a34a', fontWeight: '600' },
  expense: { color: '#dc2626' },
  axisLabel: { fontSize: 10, color: '#6b7280' },
  note: { fontSize: 11, color: '#6b7280', fontStyle: 'italic' },
  empty: { color: '#6b7280', fontStyle: 'italic' },
});
