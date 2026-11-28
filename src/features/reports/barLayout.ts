/**
 * "Son 6 ay" çubuk grafiğinin yatay yerleşimi.
 *
 * react-native-gifted-charts, `width` prop'una yalnızca çubukların alanını
 * sayar; eksen etiketleri için ayrıca `yAxisLabelWidth` kadar yer ekler.
 * Ayrıca her çubuğun sağına `spacing` (son çubuğa da) boşluk koyar. Toplam
 * içerik genişliği dolayısıyla `2 * spacing + 2 * ay * barWidth + ...` olur.
 * Bu yüzden çubuk/genişlik kararını gerçek formüle göre veriyoruz.
 */

export const CHART_PADDING = 48;
export const Y_AXIS_WIDTH = 35;
export const MONTH_COUNT = 6;
export const PAIR_SPACING = 2;
/** Yuvarlamadan kaynaklanan taşmalara bırakılan kenar payı. */
const EDGE_MARGIN = 8;

export type BarLayout = {
  /** BarChart `width` prop'u: yalnızca çubuk alanı, eksen dahil değil. */
  chartWidth: number;
  barWidth: number;
  /** Çift içindeki boşluk; BarChart `spacing` prop'u. */
  pairSpacing: number;
  /** Aylar arası boşluk; gider çubuğunun `spacing` değeri. */
  monthSpacing: number;
  /** Ay etiketinin kapsayacağı genişlik: 2 çubuk + çift içi boşluk. */
  labelWidth: number;
  /** BarChart'ın beklenen içerik genişliği (eksen hariç). */
  totalWidth: number;
};

/** Ekran genişliğinden grafik için kullanılabilir alanı çıkarır. */
export function getChartWidth(windowWidth: number): number {
  return Math.max(280, windowWidth - CHART_PADDING);
}

/**
 * gifted-charts'ın kullandığı formül:
 * `initialSpacing + endSpacing + Σ(barWidth + item.spacing)`.
 * `initialSpacing`, `endSpacing` ve çift içi `spacing` PAIR_SPACING;
 * her ayın gelir çubuğundan sonra PAIR_SPACING, gider çubuğundan sonra
 * monthSpacing boşluk var.
 */
function contentWidth(monthCount: number, barWidth: number, monthSpacing: number): number {
  return (
    2 * PAIR_SPACING +
    2 * monthCount * barWidth +
    monthCount * PAIR_SPACING +
    monthCount * monthSpacing
  );
}

export function getBarLayout(chartWidth: number, monthCount = MONTH_COUNT): BarLayout {
  if (!Number.isFinite(chartWidth) || chartWidth <= 0) {
    throw new Error('Grafik genişliği pozitif bir sayı olmalı');
  }
  if (!Number.isInteger(monthCount) || monthCount < 1) {
    throw new Error('Ay sayısı pozitif bir tam sayı olmalı');
  }

  const available = chartWidth - Y_AXIS_WIDTH - EDGE_MARGIN;
  // İlk tahmin: her ay 2 çubuk + ~0.6 çubuk kadar ay aralığı (2.6 * barWidth).
  let barWidth = Math.max(
    1,
    Math.floor((available - 2 * PAIR_SPACING - monthCount * PAIR_SPACING) / (monthCount * 2.6)),
  );
  let monthSpacing = Math.max(1, Math.round(barWidth * 0.6));

  // Yuvarlamadan dolayı taşma olursa çubuğu küçült; sınır güvenli olsun.
  while (barWidth > 1 && contentWidth(monthCount, barWidth, monthSpacing) > available) {
    barWidth -= 1;
    monthSpacing = Math.max(1, Math.round(barWidth * 0.6));
  }

  return {
    chartWidth: chartWidth - Y_AXIS_WIDTH,
    barWidth,
    pairSpacing: PAIR_SPACING,
    monthSpacing,
    labelWidth: 2 * barWidth + PAIR_SPACING,
    totalWidth: contentWidth(monthCount, barWidth, monthSpacing),
  };
}
