import {
  chartMaxValue,
  getBarLayout,
  getChartWidth,
  getScrollableBarLayout,
  MONTH_COUNT,
  PAIR_SPACING,
  SCROLL_BAR_WIDTH,
  SCROLL_PERIOD_SPACING,
  Y_AXIS_WIDTH,
} from '../barLayout';

describe.each([360, 411, 480])('%i dp ekran genişliğinde çubuk yerleşimi', (screenWidth) => {
  const chartWidth = getChartWidth(screenWidth);
  const layout = getBarLayout(chartWidth);

  it('6 ay kaydırmaya gerek kalmadan eksenle birlikte CHART_WIDTH\'e sığar', () => {
    expect(Y_AXIS_WIDTH + layout.totalWidth).toBeLessThanOrEqual(chartWidth);
    expect(layout.chartWidth + Y_AXIS_WIDTH).toBe(chartWidth);
    expect(layout.totalWidth).toBeLessThanOrEqual(layout.chartWidth);
  });

  it('ay etiketi gelir+gider çiftinin ortasına gelecek genişlikte', () => {
    expect(layout.labelWidth).toBe(2 * layout.barWidth + PAIR_SPACING);
    // gifted-charts etiketi `labelWidth + spacing` genişliğinde ve
    // `left: -spacing / 2` ile çizer; merkezi ilk çubuğa göre labelWidth / 2'dir.
    expect(layout.labelWidth / 2).toBe(layout.barWidth + PAIR_SPACING / 2);
  });

  it('aylar arası boşluk çubuk genişliğinin yaklaşık %60\'ı', () => {
    expect(layout.monthSpacing).toBe(Math.round(layout.barWidth * 0.6));
    expect(layout.pairSpacing).toBe(PAIR_SPACING);
    expect(layout.barWidth).toBeGreaterThan(0);
  });
});

describe('getScrollableBarLayout', () => {
  it('14 ve 24 dönemde çubuk genişliğini sabit tutar, içerik ekrandan geniş olur', () => {
    const chartWidth = getChartWidth(411);
    const day = getScrollableBarLayout(chartWidth, 14);
    const week = getScrollableBarLayout(chartWidth, 12);
    const long = getScrollableBarLayout(chartWidth, 24);

    expect(day.barWidth).toBe(SCROLL_BAR_WIDTH);
    expect(week.barWidth).toBe(SCROLL_BAR_WIDTH);
    expect(long.barWidth).toBe(SCROLL_BAR_WIDTH);
    expect(day.monthSpacing).toBe(SCROLL_PERIOD_SPACING);
    expect(day.totalWidth).toBeGreaterThan(day.chartWidth);
    expect(long.totalWidth).toBeGreaterThan(day.totalWidth);
  });

  it('tek dönemde de geçerli yerleşim üretir, geçersiz girdiyi reddeder', () => {
    const layout = getScrollableBarLayout(getChartWidth(411), 1);
    expect(layout.barWidth).toBeGreaterThan(0);
    expect(() => getScrollableBarLayout(0, 1)).toThrow(/genişliği/);
    expect(() => getScrollableBarLayout(320, 0)).toThrow(/Dönem sayısı/);
    expect(() => getScrollableBarLayout(320, 1.5)).toThrow(/Dönem sayısı/);
  });
});

describe('chartMaxValue', () => {
  it('küçük günlük tutarda bin TL yerine anlamlı bir üst sınır seçer', () => {
    expect(chartMaxValue(30_000)).toBe(400); // 300 TL → 4 x 100
    expect(chartMaxValue(100_000)).toBe(1_000); // 1.000 TL → 4 x 250
    expect(chartMaxValue(195_000)).toBe(2_000); // 1.950 TL → 4 x 500
    expect(chartMaxValue(2_000_000)).toBe(20_000); // 20.000 TL → 4 x 5.000
  });

  it('sıfır ve negatif olmayan tam sayı kuruş bekler', () => {
    expect(chartMaxValue(0)).toBe(200);
    expect(() => chartMaxValue(-1)).toThrow(/Tepe değeri/);
    expect(() => chartMaxValue(12.5)).toThrow(/Tepe değeri/);
  });
});

describe('getBarLayout sınır değerleri', () => {
  it('varsayılan olarak 6 ay hesaplar', () => {
    expect(getBarLayout(getChartWidth(411))).toEqual(getBarLayout(getChartWidth(411), MONTH_COUNT));
  });

  it('çok dar ekranda da pozitif çubuk ve sığan toplam üretir', () => {
    const chartWidth = getChartWidth(240); // alt sınır: 280
    const layout = getBarLayout(chartWidth);
    expect(layout.barWidth).toBeGreaterThan(0);
    expect(Y_AXIS_WIDTH + layout.totalWidth).toBeLessThanOrEqual(chartWidth);
  });

  it('geçersiz genişlik ve ay sayısını reddeder', () => {
    expect(() => getBarLayout(0)).toThrow(/genişliği/);
    expect(() => getBarLayout(Number.NaN)).toThrow(/genişliği/);
    expect(() => getBarLayout(320, 0)).toThrow(/Ay sayısı/);
    expect(() => getBarLayout(320, 1.5)).toThrow(/Ay sayısı/);
  });
});
