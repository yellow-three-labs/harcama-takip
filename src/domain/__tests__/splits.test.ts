import { validateSplits } from '../splits';

describe('validateSplits', () => {
  it('alt kalemler toplamı ana tutara eşitse doğrular', () => {
    expect(
      validateSplits(100000, [
        { amountMinor: 60000, categoryId: 'market' },
        { amountMinor: 40000, categoryId: 'ulastirma' },
      ]),
    ).toBe(true);
  });

  it('eşit değilse farkı ve tutarları içeren açıklayıcı hata verir', () => {
    expect(() =>
      validateSplits(100000, [{ amountMinor: 80000 }, { amountMinor: 10000 }]),
    ).toThrow(/₺1\.000,00.*₺900,00/s);
  });

  it('boş bölünmüş işlemi reddeder', () => {
    expect(() => validateSplits(100000, [])).toThrow(/en az bir/);
  });

  it('negatif veya float alt kalemleri reddeder', () => {
    expect(() => validateSplits(100000, [{ amountMinor: -1000 }])).toThrow(/tamsayı|pozitif/);
    expect(() => validateSplits(1000, [{ amountMinor: 999.5 }])).toThrow(/tamsayı/);
  });

  it('ana tutar float ise reddeder', () => {
    expect(() => validateSplits(1000.5, [{ amountMinor: 1000 }])).toThrow(/tamsayı/);
  });
});
