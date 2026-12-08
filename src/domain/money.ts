/**
 * Para tutarları her yerde integer kuruş olarak tutulur. Float aritmetiği
 * kullanılmaz; bölme gerekiyorsa BigInt ile tam sayı bölmesi yapılır.
 */

/** Tutarın güvenli bir tamsayı kuruş olduğunu doğrular. */
export function assertMinor(value: number, label = 'Tutar'): void {
  if (!Number.isSafeInteger(value)) {
    throw new TypeError(`${label} güvenli bir tamsayı kuruş olmalıdır: ${value}`);
  }
}

/** Kuruşları toplar; ara ve sonuç tutarlarını doğrular. */
export function sumMinor(values: readonly number[]): number {
  let total = 0;
  for (const value of values) {
    assertMinor(value);
    total += value;
    assertMinor(total, 'Toplam tutar');
  }
  return total;
}

const TRY_PATTERN = /^([+-]?)(\d{1,3}(?:\.\d{3})*|\d+)(?:,(\d{1,2}))?$/;

/** "1.250,75" → 125075. Nokta binlik, virgül kuruş ayıracıdır. */
export function parseTRY(input: string): number {
  if (typeof input !== 'string') {
    throw new TypeError('TRY tutarı metin olarak verilmelidir');
  }
  const normalized = input
    .trim()
    .replace(/^₺\s*/, '')
    .replace(/^([+-])\s*₺\s*/, '$1')
    .trim();
  const match = TRY_PATTERN.exec(normalized);
  if (!match) {
    throw new TypeError(`Geçersiz TRY tutarı: "${input}"`);
  }

  const [, sign, majorPart, minorPart] = match;
  const major = Number(majorPart.replace(/\./g, ''));
  const cents = Number((minorPart ?? '').padEnd(2, '0'));
  const result = (sign === '-' ? -1 : 1) * (major * 100 + cents);
  assertMinor(result);
  return result;
}

/**
 * Tutar girişini yazarken güvenli biçime getirir: yalnız rakam, virgül ve nokta
 * kalır. Nokta ondalık ayırıcıysa virgüle çevrilir; binlik ayırıcıysa atılır.
 * Kuruş iki basamakla sınırlanır, baştaki sıfırlar kırpılır ve ",5" → "0,5"
 * olur. Kullanıcı henüz ondalık yazmadıysa sondaki virgül korunur.
 */
export function sanitizeAmountInput(input: string): string {
  if (typeof input !== 'string') return '';

  const raw = input.replace(/[^\d.,]/g, '');
  if (!raw) return '';

  let integerPart = '';
  let decimalPart = '';
  let hasComma = false;

  const commaIndex = raw.indexOf(',');
  if (commaIndex >= 0) {
    hasComma = true;
    integerPart = raw.slice(0, commaIndex).replace(/[.,]/g, '');
    decimalPart = raw.slice(commaIndex + 1).replace(/\D/g, '').slice(0, 2);
  } else if (raw.includes('.')) {
    const parts = raw.split('.');
    if (parts.length === 2 && parts[1].length !== 3) {
      // "12.5" / "12.50" → ondalık ayırıcı; "1.250" binlik sayılır.
      hasComma = true;
      integerPart = parts[0];
      decimalPart = parts[1].slice(0, 2);
    } else {
      // Tek başına üç haneli ya da çoklu nokta: binlik ayırıcı.
      integerPart = parts.join('');
    }
  } else {
    integerPart = raw;
  }

  integerPart = integerPart.replace(/\D/g, '').replace(/^0+(?=\d)/, '');
  if (!integerPart) {
    if (!hasComma && !decimalPart) return '';
    integerPart = '0';
  }

  return hasComma ? `${integerPart},${decimalPart}` : integerPart;
}

/** Kuruşları Türkçe basamaklarla yazar; simge eklemez (giriş alanları için). */
function formatMinor(minor: number): string {
  assertMinor(minor);
  const sign = minor < 0 ? '-' : '';
  const digits = Math.abs(minor).toString().padStart(3, '0');
  const major = digits.slice(0, -2).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return `${sign}${major},${digits.slice(-2)}`;
}

/** 125075 → "₺1.250,75". Biçimlendirme de tam sayı abs/dilim ile yapılır. */
export function formatTRY(minor: number): string {
  assertMinor(minor);
  return minor < 0 ? `-₺${formatMinor(minor).slice(1)}` : `₺${formatMinor(minor)}`;
}

/** 600000 → "6.000,00". Giriş alanlarında para simgesi gösterilmez. */
export function formatTRYInput(minor: number): string {
  return formatMinor(minor);
}

/**
 * Grafik eksenleri için kısaltılmış TL tutarı: 150000 → "1,5 B",
 * 120000000 → "1,2 Mn". Yuvarlama kuruş üzerinde tam sayıyla yapılır.
 */
export function formatCompactTRY(minor: number): string {
  assertMinor(minor);
  const sign = minor < 0 ? '-' : '';
  const abs = Math.abs(minor);

  const ondaBin = Math.round(abs / 10_000);
  const ondaMilyon = Math.round(abs / 10_000_000);

  if (ondaMilyon >= 10) return `${sign}${tenths(ondaMilyon)} Mn`;
  if (ondaBin >= 10) return `${sign}${tenths(ondaBin)} B`;
  return `${sign}${Math.round(abs / 100)}`;
}

/** 15 → "1,5", 12 → "12" (ondalık bir basamak, Türkçe ayırıcı). */
function tenths(value: number): string {
  const whole = Math.floor(value / 10);
  const fraction = value % 10;
  return fraction === 0 ? `${whole}` : `${whole},${fraction}`;
}
