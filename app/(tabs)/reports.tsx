import { useLiveQuery } from 'drizzle-orm/expo-sqlite';
import { isNull } from 'drizzle-orm';
import { addDays, format } from 'date-fns';
import { tr } from 'date-fns/locale';
import { useState } from 'react';
import { BarChart, PieChart } from 'react-native-gifted-charts';
import { Dimensions, ScrollView, StyleSheet, Text, View } from 'react-native';

import AppButton from '@/src/components/AppButton';
import MonthPicker from '@/src/features/common/MonthPicker';
import {
  categories as categoriesTable,
  installmentItems,
  transactionSplits,
  transactions as transactionsTable,
} from '@/src/db/schema';
import { formatPercentTR } from '@/src/domain/format';
import { formatCompactTRY, formatTRY } from '@/src/domain/money';
import { categoryBreakdown, periodTotals, type PeriodGranularity, type PeriodTotal } from '@/src/domain/reports';
import { useDatabase } from '@/src/features/bootstrap/DatabaseContext';
import {
  chartMaxValue,
  chartNoOfSections,
  getChartWidth,
  getScrollableBarLayout,
  Y_AXIS_WIDTH,
} from '@/src/features/reports/barLayout';

const COLORS = ['#2563eb', '#dc2626', '#16a34a', '#f59e0b', '#7c3aed', '#0891b2', '#db2777', '#4b5563'];
const CHART_WIDTH = getChartWidth(Dimensions.get('window').width);

const PERIOD_OPTIONS: ReadonlyArray<{
  granularity: PeriodGranularity;
  title: string;
  count: number;
}> = [
  { granularity: 'day', title: 'Gün', count: 14 },
  { granularity: 'week', title: 'Hafta', count: 12 },
  { granularity: 'month', title: 'Ay', count: 12 },
];

function axisLabel(period: PeriodTotal, granularity: PeriodGranularity): string {
  const { start } = period;
  if (granularity === 'day') {
    return start.getDate() === 1
      ? format(start, 'd MMM', { locale: tr })
      : String(start.getDate());
  }
  if (granularity === 'week') return format(start, 'd MMM', { locale: tr });
  // Yıl değişimini Ocak ayında göster; diğer aylar kısaltma ile kalır.
  return start.getMonth() === 0
    ? format(start, 'MMM yy', { locale: tr })
    : format(start, 'MMM', { locale: tr });
}

function periodRangeLabel(period: PeriodTotal, granularity: PeriodGranularity): string {
  const { start } = period;
  if (granularity === 'day') return format(start, 'd MMMM yyyy', { locale: tr });
  if (granularity === 'month') return format(start, 'MMMM yyyy', { locale: tr });

  const end = addDays(start, 6);
  if (start.getMonth() === end.getMonth()) {
    return `${format(start, 'd', { locale: tr })} – ${format(end, 'd MMMM yyyy', { locale: tr })}`;
  }
  return `${format(start, 'd MMMM', { locale: tr })} – ${format(end, 'd MMMM yyyy', { locale: tr })}`;
}

export default function RaporlarEkrani() {
  const db = useDatabase();
  const [month, setMonth] = useState(() => format(new Date(), 'yyyy-MM'));
  const [granularity, setGranularity] = useState<PeriodGranularity>('month');
  const [selectedKey, setSelectedKey] = useState<string | null>(null);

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

  const periodOption =
    PERIOD_OPTIONS.find((option) => option.granularity === granularity) ?? PERIOD_OPTIONS[2];
  const periods = periodTotals(entries, granularity, new Date(), periodOption.count, items);
  const hasPeriodData = periods.some(
    (item) => item.incomeMinor !== 0 || item.expenseMinor !== 0,
  );
  const peakMinor = periods.reduce(
    (peak, item) => Math.max(peak, item.incomeMinor, item.expenseMinor),
    0,
  );
  const maxValue = chartMaxValue(peakMinor);
  const noOfSections = chartNoOfSections(maxValue);
  const layout = getScrollableBarLayout(CHART_WIDTH, periods.length);
  const barData = periods.flatMap((item) => {
    const label = axisLabel(item, granularity);
    const onPress = () => setSelectedKey(item.key);
    return [
      { value: item.incomeMinor / 100, frontColor: '#16a34a', label, onPress },
      {
        value: item.expenseMinor / 100,
        frontColor: '#dc2626',
        spacing: layout.monthSpacing,
        onPress,
      },
    ];
  });

  const selectedPeriod =
    periods.find((item) => item.key === selectedKey) ?? periods[periods.length - 1];
  const netMinor = selectedPeriod.incomeMinor - selectedPeriod.expenseMinor;

  function chooseGranularity(next: PeriodGranularity) {
    setGranularity(next);
    setSelectedKey(null);
  }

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

      <Text style={styles.heading}>Gelir / gider</Text>
      <View style={styles.periodButtons}>
        {PERIOD_OPTIONS.map((option) => (
          <AppButton
            key={option.granularity}
            title={option.title}
            selected={granularity === option.granularity}
            onPress={() => chooseGranularity(option.granularity)}
          />
        ))}
      </View>
      <View style={styles.legend}>
        <Text style={styles.legendText}>■ Gelir</Text>
        <Text style={[styles.legendText, styles.expense]}>■ Gider</Text>
      </View>
      {hasPeriodData ? (
        <>
          <BarChart
            key={granularity}
            data={barData}
            width={layout.chartWidth}
            height={220}
            barWidth={layout.barWidth}
            spacing={layout.pairSpacing}
            initialSpacing={layout.pairSpacing}
            endSpacing={layout.pairSpacing}
            labelWidth={layout.labelWidth}
            yAxisLabelWidth={Y_AXIS_WIDTH}
            scrollToEnd
            showScrollIndicator={false}
            nestedScrollEnabled
            maxValue={maxValue}
            noOfSections={noOfSections}
            roundedTop
            xAxisLabelTextStyle={styles.periodAxisLabel}
            yAxisTextStyle={styles.axisLabel}
            formatYLabel={(value) => formatCompactTRY(Math.round(Number(value)) * 100)}
          />
        </>
      ) : (
        <Text style={styles.empty}>Bu dönemde kayıt yok.</Text>
      )}

      {hasPeriodData ? (
        <View style={styles.selectionCard}>
          <Text style={styles.selectionTitle}>{periodRangeLabel(selectedPeriod, granularity)}</Text>
          <View style={styles.selectionRow}>
            <Text style={styles.selectionLabel}>Gelir</Text>
            <Text style={[styles.selectionValue, styles.income]}>
              {formatTRY(selectedPeriod.incomeMinor)}
            </Text>
          </View>
          <View style={styles.selectionRow}>
            <Text style={styles.selectionLabel}>Gider</Text>
            <Text style={[styles.selectionValue, styles.expense]}>
              {formatTRY(selectedPeriod.expenseMinor)}
            </Text>
          </View>
          <View style={styles.selectionRow}>
            <Text style={styles.selectionNetLabel}>Net</Text>
            <Text
              style={[
                styles.selectionNet,
                netMinor > 0 ? styles.income : netMinor < 0 ? styles.expense : styles.neutral,
              ]}>
              {formatTRY(netMinor)}
            </Text>
          </View>
        </View>
      ) : null}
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
  periodButtons: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  legend: { flexDirection: 'row', gap: 16 },
  legendText: { color: '#16a34a', fontWeight: '600' },
  expense: { color: '#dc2626' },
  income: { color: '#15803d' },
  neutral: { color: '#6b7280' },
  axisLabel: { fontSize: 10, color: '#6b7280' },
  periodAxisLabel: { fontSize: 8, color: '#6b7280' },
  note: { fontSize: 11, color: '#6b7280', fontStyle: 'italic' },
  empty: { color: '#6b7280', fontStyle: 'italic' },
  selectionCard: {
    gap: 6,
    padding: 12,
    borderRadius: 10,
    backgroundColor: '#f9fafb',
    borderWidth: 1,
    borderColor: '#e5e7eb',
  },
  selectionTitle: { fontSize: 15, fontWeight: '700', marginBottom: 2 },
  selectionRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  selectionLabel: { fontSize: 14, color: '#4b5563' },
  selectionValue: { fontSize: 14, fontWeight: '600' },
  selectionNetLabel: { fontSize: 15, fontWeight: '700' },
  selectionNet: { fontSize: 16, fontWeight: '700' },
});
