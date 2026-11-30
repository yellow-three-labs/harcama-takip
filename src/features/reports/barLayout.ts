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
/** Kaydırılabilir grafikte 14–24 dönemin okunabilir kalması için sabit çubuk. */
export const SCROLL_BAR_WIDTH = 10;
export const SCROLL_PERIOD_SPACING = 12;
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

/**
 * Gün/hafta/ay seçicide kullanılan kaydırılabilir yerleşim. Çubuk genişliği ve
 * aralık dönem sayısından bağımsız sabittir; içerik ekrandan genişse yatay
 * kaydırılır ve açılışta en sağdaki (bugünkü) döneme gidilir.
 */
export function getScrollableBarLayout(chartWidth: number, periodCount: number): BarLayout {
  if (!Number.isFinite(chartWidth) || chartWidth <= 0) {
    throw new Error('Grafik genişliği pozitif bir sayı olmalı');
  }
  if (!Number.isInteger(periodCount) || periodCount < 1) {
    throw new Error('Dönem sayısı pozitif bir tam sayı olmalı');
  }

  return {
    chartWidth: chartWidth - Y_AXIS_WIDTH,
    barWidth: SCROLL_BAR_WIDTH,
    pairSpacing: PAIR_SPACING,
    monthSpacing: SCROLL_PERIOD_SPACING,
    labelWidth: 2 * SCROLL_BAR_WIDTH + PAIR_SPACING,
    totalWidth: contentWidth(periodCount, SCROLL_BAR_WIDTH, SCROLL_PERIOD_SPACING),
  };
}

/**
 * Çubuk grafiğin TL cinsinden üst sınırı. Tepe değeri, 4 bölmeye bölündüğünde
 * eksen etiketleri anlamlı kalacak bir adıma (100/500/1000/5000…) yuvarlar.
 */
const CHART_STEPS_TL = [
  50, 100, 250, 500, 1_000, 2_500, 5_000, 10_000, 25_000, 50_000, 100_000, 250_000,
  500_000, 1_000_000, 2_500_000, 5_000_000, 10_000_000,
] as const;

export function chartMaxValue(peakMinor: number): number {
  if (!Number.isSafeInteger(peakMinor) || peakMinor < 0) {
    throw new TypeError(`Tepe değeri negatif olmayan bir tamsayı kuruş olmalıdır: ${peakMinor}`);
  }
  const peakTl = peakMinor / 100;
  const target = Math.max(peakTl, 100);
  const step =
    CHART_STEPS_TL.find((candidate) => candidate * 4 >= target) ??
    Math.ceil(target / 4 / 1_000) * 1_000;
  return step * 4;
}
