import {
  getBarLayout,
  getChartWidth,
  MONTH_COUNT,
  PAIR_SPACING,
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
