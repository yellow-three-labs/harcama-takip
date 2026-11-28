import { formatPercentTR } from '../format';

describe('formatPercentTR', () => {
  it.each([
    [0, '%0'],
    [0.005, '%0,5'],
    [0.075, '%7,5'],
    [0.9231, '%92,3'],
    [0.9236, '%92,4'],
    [1, '%100'],
    [0.9999, '%100'],
    [12.345, '%1.234,5'],
    [-0.125, '-%12,5'],
  ])('%s oranını %s olarak biçimlendirir', (ratio, expected) => {
    expect(formatPercentTR(ratio)).toBe(expected);
  });

  it('sayı olmayan ve sonsuz oranı reddeder', () => {
    expect(() => formatPercentTR(Number.NaN)).toThrow(/oran/);
    expect(() => formatPercentTR(Number.POSITIVE_INFINITY)).toThrow(/oran/);
    expect(() => formatPercentTR('0,5' as unknown as number)).toThrow(/oran/);
  });
});
