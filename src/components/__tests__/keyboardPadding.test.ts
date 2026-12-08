import { resolveKeyboardPaddingBottom } from '../keyboardPadding';

describe('resolveKeyboardPaddingBottom', () => {
  it('klavye kapalıyken çağıranın paddingBottom değerini korur', () => {
    expect(resolveKeyboardPaddingBottom({ paddingBottom: 16 }, 0)).toBe(16);
  });

  it('klavye açıldığında klavye yüksekliğini ve 24 payı ekler', () => {
    expect(resolveKeyboardPaddingBottom({ paddingBottom: 16 }, 300)).toBe(340);
  });

  it('çağıranın paddingBottom değeri yoksa 0 kabul eder', () => {
    expect(resolveKeyboardPaddingBottom(undefined, 250)).toBe(274);
  });

  it('dizi stilini düzleştirip paddingBottom değerini okur', () => {
    expect(resolveKeyboardPaddingBottom([{ padding: 8 }, { paddingBottom: 20 }], 100)).toBe(144);
  });

  it('padding kısaltması verilmişse alt boşluk olarak onu kullanır', () => {
    expect(resolveKeyboardPaddingBottom({ padding: 12 }, 200)).toBe(236);
  });
});
