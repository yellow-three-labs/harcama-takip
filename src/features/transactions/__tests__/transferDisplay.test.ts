import type { TransactionType } from '@/src/domain/types';
import { transferDisplay, transferDisplayPrefix } from '../transferDisplay';

function tx(overrides: Partial<{
  type: TransactionType;
  accountId: string;
  toAccountId: string | null;
}> = {}) {
  return {
    type: 'transfer' as const,
    accountId: 'kaynak',
    toAccountId: 'hedef',
    ...overrides,
  };
}

describe('transferDisplay', () => {
  it('tüm hesaplarda önek göstermez', () => {
    expect(transferDisplay(tx(), null)).toEqual({ prefix: undefined });
    expect(transferDisplayPrefix(tx(), null)).toBeUndefined();
  });

  it('filtre kaynak hesapsa para çıktığı için eksi gösterir', () => {
    expect(transferDisplay(tx(), 'kaynak')).toEqual({ prefix: '−' });
  });

  it('filtre hedef hesapsa para girdiği için artı gösterir', () => {
    expect(transferDisplay(tx(), 'hedef')).toEqual({ prefix: '+' });
  });

  it('filtre transferle ilgisizse önek göstermez', () => {
    expect(transferDisplay(tx(), 'baska')).toEqual({ prefix: undefined });
  });

  it('transfer olmayan işlemlerde önek üretmez', () => {
    expect(transferDisplay(tx({ type: 'expense' }), 'kaynak')).toEqual({ prefix: undefined });
    expect(transferDisplay(tx({ type: 'income' }), 'hedef')).toEqual({ prefix: undefined });
  });
});
