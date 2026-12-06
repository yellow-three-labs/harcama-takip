import { useLiveQuery } from 'drizzle-orm/expo-sqlite';
import { isNull } from 'drizzle-orm';
import { addDays, format } from 'date-fns';
import { tr } from 'date-fns/locale';
import { useState } from 'react';
import { BarChart, PieChart } from 'react-native-gifted-charts';
import { Dimensions, ScrollView, StyleSheet, Text, View } from 'react-native';

import AppButton from '@/src/components/AppButton';
import { Card } from '@/src/components/Card';
import { ListRow } from '@/src/components/ListRow';
import { MoneyText } from '@/src/components/MoneyText';
import { SegmentedControl } from '@/src/components/SegmentedControl';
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
import { useRefundEntries } from '@/src/features/transactions/useRefundEntries';
import {
  chartMaxValue,
  chartNoOfSections,
  getChartWidth,
  getScrollableBarLayout,
  Y_AXIS_WIDTH,
} from '@/src/features/reports/barLayout';
import { useTheme } from '@/src/theme';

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
  const { theme } = useTheme();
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
  const refundEntries = useRefundEntries();
  const ledgerEntries = [...entries, ...refundEntries];
  const items = installmentRows ?? [];
  const breakdown = categoryBreakdown(ledgerEntries, splitRows ?? [], month, items);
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

  const periodOption =
    PERIOD_OPTIONS.find((option) => option.granularity === granularity) ?? PERIOD_OPTIONS[2];
  const periods = periodTotals(ledgerEntries, granularity, new Date(), periodOption.count, items);
  const hasPeriodData = periods.some(
    (item) => item.incomeMinor !== 0 || item.expenseMinor !== 0,
  );
  const peakMinor = periods.reduce(
    (peak, item) => Math.max(peak, item.incomeMinor, item.expenseMinor),
    0,
  );
  const maxValue = chartMaxValue(peakMinor);
  const noOfSections = chartNoOfSections(maxValue);
  const CHART_WIDTH = getChartWidth(Dimensions.get('window').width);
  const layout = getScrollableBarLayout(CHART_WIDTH, periods.length);
  const barData = periods.flatMap((item) => {
    const label = axisLabel(item, granularity);
    const onPress = () => setSelectedKey(item.key);
    return [
      { value: item.incomeMinor / 100, frontColor: theme.colors.income, label, onPress },
      {
        value: item.expenseMinor / 100,
        frontColor: theme.colors.expense,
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

  const pieData = breakdown.map((item, index) => ({
    value: item.amountMinor / 100,
    color: theme.colors.chartColors[index % theme.colors.chartColors.length],
  }));

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: theme.colors.background }}
      contentContainerStyle={[styles.container, { backgroundColor: theme.colors.background }]}>
      <MonthPicker month={month} onChange={setMonth} />

      <Text style={[styles.heading, { color: theme.colors.text }]}>Gider kategorileri</Text>
      <Card>
        <View style={styles.pieWrap}>
          {pieData.length > 0 ? (
            <PieChart
              data={pieData}
              radius={110}
              showText={false}
              donut={false}
              backgroundColor={theme.colors.surface}
            />
          ) : (
            <Text style={[styles.empty, { color: theme.colors.textMuted }]}>Bu ay için gider kaydı yok.</Text>
          )}
        </View>
        {breakdown.map((item, index) => (
          <ListRow
            key={item.categoryId ?? 'kategorisiz'}
            left={<View style={[styles.dot, { backgroundColor: theme.colors.chartColors[index % theme.colors.chartColors.length] }]} />}
            title={item.categoryId ? (categoryNames.get(item.categoryId) ?? 'Kategorisiz') : 'Kategorisiz'}
            value={
              <>
                <MoneyText amountMinor={item.amountMinor} tone="expense" size="md" />
                <Text style={[styles.percent, { color: theme.colors.textMuted }]}> · {formatPercentTR(item.percentage / 100)}</Text>
              </>
            }
            last={index === breakdown.length - 1}
          />
        ))}
      </Card>
      {hasInstallmentInMonth ? (
        <Text style={[styles.note, { color: theme.colors.textMuted }]}>Taksitli alışverişler aylık taksit tutarıyla sayılır.</Text>
      ) : null}

      <Text style={[styles.heading, { color: theme.colors.text }]}>Gelir / gider</Text>
      <SegmentedControl
        options={PERIOD_OPTIONS.map((o) => o.title)}
        value={periodOption.title}
        onChange={(value) => {
          const opt = PERIOD_OPTIONS.find((o) => o.title === value);
          if (opt) chooseGranularity(opt.granularity);
        }}
      />
      <View style={[styles.legend, { gap: 16 }]}>
        <Text style={[styles.legendText, { color: theme.colors.income }]}>■ Gelir</Text>
        <Text style={[styles.legendText, { color: theme.colors.expense }]}>■ Gider</Text>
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
            xAxisColor={theme.colors.border}
            yAxisColor={theme.colors.border}
            rulesColor={theme.colors.border}
            backgroundColor={theme.colors.surface}
            xAxisLabelTextStyle={{ fontSize: 8, color: theme.colors.textMuted }}
            yAxisTextStyle={{ fontSize: 10, color: theme.colors.textMuted }}
            formatYLabel={(value) => formatCompactTRY(Math.round(Number(value)) * 100)}
          />
        </>
      ) : (
        <Text style={[styles.empty, { color: theme.colors.textMuted }]}>Bu dönemde kayıt yok.</Text>
      )}

      {hasPeriodData ? (
        <Card>
          <Text style={[styles.selectionTitle, { color: theme.colors.text }]}>{periodRangeLabel(selectedPeriod, granularity)}</Text>
          <ListRow
            title={<Text style={[styles.selectionLabel, { color: theme.colors.text }]}>Gelir</Text>}
            value={<MoneyText amountMinor={selectedPeriod.incomeMinor} tone="income" size="md" />}
          />
          <ListRow
            title={<Text style={[styles.selectionLabel, { color: theme.colors.text }]}>Gider</Text>}
            value={<MoneyText amountMinor={selectedPeriod.expenseMinor} tone="expense" size="md" />}
          />
          <ListRow
            last
            title={<Text style={[styles.selectionNetLabel, { color: theme.colors.text }]}>Net</Text>}
            value={<MoneyText amountMinor={netMinor} tone="auto" size="lg" />}
          />
        </Card>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: 16, gap: 10 },
  heading: { fontSize: 18, fontWeight: '700', marginTop: 12 },
  pieWrap: { alignItems: 'center', marginBottom: 8 },
  dot: { width: 10, height: 10, borderRadius: 5 },
  percent: { fontSize: 14, fontWeight: '500' },
  periodButtons: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  legend: { flexDirection: 'row' },
  legendText: { fontWeight: '600' },
  axisLabel: { fontSize: 10 },
  periodAxisLabel: { fontSize: 8 },
  note: { fontSize: 11, fontStyle: 'italic' },
  empty: { fontStyle: 'italic' },
  selectionTitle: { fontSize: 15, fontWeight: '700', marginBottom: 2 },
  selectionRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  selectionLabel: { fontSize: 14 },
  selectionValue: { fontSize: 14, fontWeight: '600' },
  selectionNetLabel: { fontSize: 15, fontWeight: '700' },
  selectionNet: { fontSize: 16, fontWeight: '700' },
});
