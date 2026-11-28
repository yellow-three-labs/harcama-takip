/**
 * Oran (0,9231 → %92,3) Türkçe biçimde sunulur: tek ondalık, virgül ayırıcı.
 * Yüzde zaten 0-100 arasında verilmişse çağıran taraf 100'e bölmelidir.
 */
export function formatPercentTR(ratio: number): string {
  if (typeof ratio !== 'number' || !Number.isFinite(ratio)) {
    throw new TypeError(`Geçersiz oran: ${String(ratio)}`);
  }

  const sign = ratio < 0 ? '-' : '';
  const tenths = Math.round(Math.abs(ratio) * 1000);
  const whole = Math.floor(tenths / 10).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  const fraction = tenths % 10;

  return `${sign}%${whole}${fraction === 0 ? '' : `,${fraction}`}`;
}
