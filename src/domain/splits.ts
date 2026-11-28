import { formatTRY, sumMinor } from './money';
import type { SplitInput } from './types';

/** SQLite trigger ile aynı kuralın uygulama katmanındaki karşılığı. */
export function validateSplits(totalMinor: number, splits: readonly SplitInput[]): true {
  if (!Array.isArray(splits) || splits.length === 0) {
    throw new TypeError('Bölünmüş işlemde en az bir alt kalem olmalıdır');
  }

  let sum = 0;
  for (const split of splits) {
    if (!Number.isSafeInteger(split.amountMinor) || split.amountMinor <= 0) {
      throw new TypeError(`Alt kalem tutarı pozitif bir tamsayı kuruş olmalıdır: ${split.amountMinor}`);
    }
    sum = sumMinor([sum, split.amountMinor]);
  }

  if (sum !== totalMinor) {
    throw new Error(
      `Alt kalemlerin toplamı ana tutara eşit olmalıdır: ana tutar ${formatTRY(totalMinor)}, alt kalemler ${formatTRY(sum)}`,
    );
  }

  return true;
}
