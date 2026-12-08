import {
  assertMinor,
  formatCompactTRY,
  formatTRY,
  formatTRYInput,
  parseTRY,
  sanitizeAmountInput,
  sumMinor,
} from '../money';

describe('parseTRY', () => {
  it.each([
    ['1.250,75', 125075],
    ['1250,75', 125075],
    ['1.250', 125000],
    ['0', 0],
    ['0,00', 0],
    ['0,05', 5],
    ['-1.250,75', -125075],
    ['+500', 50000],
    ['₺1.250,75', 125075],
    ['  1.250,75  ', 125075],
  ])('%s girdisini %i kuruşa çevirir', (input, expected) => {
    expect(parseTRY(input)).toBe(expected);
  });

  it.each(['', 'abc', '1250.75', '1.25', '1,25,75', '1.250,755', '₺', '1 250,75'])(
    '%s gibi geçersiz girdiyi reddeder',
    (input) => {
      expect(() => parseTRY(input)).toThrow();
    },
  );

  it('güvenli olmayan tamsayıyı reddeder', () => {
    expect(() => parseTRY('90.071.992.547.409,92')).toThrow(/güvenli/);
  });

  it('metin dışı girdiyi reddeder', () => {
    expect(() => parseTRY(125075 as unknown as string)).toThrow(/metin/);
  });
});

describe('sanitizeAmountInput', () => {
  it.each([
    ['12.5', '12,5'],
    ['12,50', '12,50'],
    ['1.250,00', '1250,00'],
    ['abc12', '12'],
    ['12,345', '12,34'],
    [',5', '0,5'],
    ['', ''],
    ['12', '12'],
    ['12,', '12,'],
    ['12.', '12,'],
    ['0', '0'],
    ['0,', '0,'],
    ['-12', '12'],
    ['1.250', '1250'],
    ['1 250,75', '1250,75'],
    ['₺1.250,75', '1250,75'],
    ['12.345.678,90', '12345678,90'],
    ['1,2,3', '1,23'],
    ['0012', '12'],
  ])('%s girdisini %s olarak temizler', (input, expected) => {
    expect(sanitizeAmountInput(input)).toBe(expected);
  });

  it('temizlenen metin parseTRY ile tutarlıdır', () => {
    expect(parseTRY(sanitizeAmountInput('1.250,75'))).toBe(125075);
    expect(parseTRY(sanitizeAmountInput('12.5'))).toBe(1250);
  });

  it('metin dışı girdide boş metin döndürür', () => {
    expect(sanitizeAmountInput(12 as unknown as string)).toBe('');
  });
});

describe('formatTRY', () => {
  it.each([
    [125075, '₺1.250,75'],
    [100000, '₺1.000,00'],
    [5, '₺0,05'],
    [0, '₺0,00'],
    [-125075, '-₺1.250,75'],
    [-5, '-₺0,05'],
    [123456789, '₺1.234.567,89'],
  ])('%i kuruşu %s olarak biçimlendirir', (minor, expected) => {
    expect(formatTRY(minor)).toBe(expected);
  });

  it('kuruş olmayan (float) girdiyi reddeder', () => {
    expect(() => formatTRY(1250.75)).toThrow(/tamsayı/);
    expect(() => formatTRY(-0.5)).toThrow(/tamsayı/);
  });

  it('güvenli olmayan tamsayıyı reddeder', () => {
    expect(() => formatTRY(Number.MAX_SAFE_INTEGER + 1)).toThrow(/güvenli/);
  });

  it('parseTRY ile gidiş-dönüş tutarlıdır', () => {
    expect(parseTRY(formatTRY(-987654))).toBe(-987654);
    expect(parseTRY(formatTRY(0))).toBe(0);
  });
});

describe('formatTRYInput', () => {
  it.each([
    [600000, '6.000,00'],
    [125075, '1.250,75'],
    [100000, '1.000,00'],
    [5, '0,05'],
    [0, '0,00'],
    [-125075, '-1.250,75'],
    [123456789, '1.234.567,89'],
  ])('%i kuruşu giriş için %s olarak biçimlendirir', (minor, expected) => {
    expect(formatTRYInput(minor)).toBe(expected);
    expect(formatTRYInput(minor)).not.toContain('₺');
  });

  it('parseTRY ile gidiş-dönüş tutarlıdır', () => {
    expect(parseTRY(formatTRYInput(600000))).toBe(600000);
    expect(parseTRY(formatTRYInput(-987654))).toBe(-987654);
  });

  it('formatTRY ile aynı basamakları kullanır, yalnız simgeyi düşürür', () => {
    expect(formatTRYInput(125075)).toBe(formatTRY(125075).replace('₺', ''));
  });

  it('kuruş olmayan ve güvensiz tutarı reddeder', () => {
    expect(() => formatTRYInput(1250.75)).toThrow(/tamsayı/);
    expect(() => formatTRYInput(Number.MAX_SAFE_INTEGER + 1)).toThrow(/güvenli/);
  });
});

describe('formatCompactTRY', () => {
  it.each([
    [0, '0'],
    [50000, '500'],
    [125075, '1,3 B'],
    [150000, '1,5 B'],
    [1200000, '12 B'],
    [1234567, '12,3 B'],
    [99999900, '1 Mn'],
    [120000000, '1,2 Mn'],
    [-150000, '-1,5 B'],
  ])('%i kuruşu %s olarak kısaltır', (minor, expected) => {
    expect(formatCompactTRY(minor)).toBe(expected);
  });

  it('kuruş olmayan ve güvensiz tutarı reddeder', () => {
    expect(() => formatCompactTRY(1250.75)).toThrow(/tamsayı/);
    expect(() => formatCompactTRY(Number.MAX_SAFE_INTEGER + 1)).toThrow(/güvenli/);
  });
});

describe('assertMinor ve sumMinor', () => {
  it('geçerli tutarı doğrular, float ve güvensiz tutarı reddeder', () => {
    expect(() => assertMinor(42)).not.toThrow();
    expect(() => assertMinor(4.2)).toThrow(/tamsayı/);
    expect(() => assertMinor(Infinity)).toThrow(/güvenli/);
  });

  it('kuruşları toplar ve sonucu doğrular', () => {
    expect(sumMinor([100000, -25000, 5])).toBe(75005);
    expect(sumMinor([])).toBe(0);
    expect(() => sumMinor([10, 0.5])).toThrow(/tamsayı/);
  });
});
