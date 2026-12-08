import { computeNetWorth } from '../netWorth';
import type { BalanceEntry } from '../types';

const account = (
  id: string,
  type: 'cash' | 'bank' | 'credit_card' | 'person',
  openingBalanceMinor = 0,
) => ({ id, type, openingBalanceMinor });

const entry = (
  partial: Partial<BalanceEntry> & Pick<BalanceEntry, 'type' | 'amountMinor' | 'accountId'>,
): BalanceEntry => ({
  toAccountId: null,
  ...partial,
});

describe('computeNetWorth', () => {
  it('boş liste → hepsi 0', () => {
    expect(computeNetWorth([], [])).toEqual({
      assetsMinor: 0,
      cardDebtMinor: 0,
      receivableMinor: 0,
      payableMinor: 0,
      netMinor: 0,
    });
  });

  it('nakit+banka toplamı', () => {
    const accounts = [
      account('nakit', 'cash', 100000),
      account('banka', 'bank', 250000),
    ];
    expect(computeNetWorth(accounts, [])).toEqual({
      assetsMinor: 350000,
      cardDebtMinor: 0,
      receivableMinor: 0,
      payableMinor: 0,
      netMinor: 350000,
    });
  });

  it('kart borcu düşer', () => {
    const accounts = [
      account('nakit', 'cash', 100000),
      account('kart', 'credit_card', 0),
    ];
    const entries: BalanceEntry[] = [
      entry({ type: 'expense', accountId: 'kart', amountMinor: 400000 }),
    ];
    expect(computeNetWorth(accounts, entries)).toEqual({
      assetsMinor: 100000,
      cardDebtMinor: 400000,
      receivableMinor: 0,
      payableMinor: 0,
      netMinor: -300000,
    });
  });

  it('kişi hesabı yok sayılır', () => {
    const accounts = [
      account('nakit', 'cash', 50000),
      account('ahmet', 'person', 150000),
    ];
    expect(computeNetWorth(accounts, [])).toEqual({
      assetsMinor: 50000,
      cardDebtMinor: 0,
      receivableMinor: 0,
      payableMinor: 0,
      netMinor: 50000,
    });
  });

  it('transfer (bankadan karta ödeme) neti değiştirmez', () => {
    const accounts = [
      account('banka', 'bank', 200000),
      account('kart', 'credit_card', 0),
    ];
    const entries: BalanceEntry[] = [
      entry({ type: 'expense', accountId: 'kart', amountMinor: 80000 }),
      entry({
        type: 'transfer',
        accountId: 'banka',
        toAccountId: 'kart',
        amountMinor: 50000,
      }),
    ];
    expect(computeNetWorth(accounts, entries)).toEqual({
      assetsMinor: 150000,
      cardDebtMinor: 30000,
      receivableMinor: 0,
      payableMinor: 0,
      netMinor: 120000,
    });
  });

  it('pozitif kart bakiyesi varlığa eklenir, borca değil', () => {
    const accounts = [
      account('nakit', 'cash', 10000),
      account('kart', 'credit_card', 5000),
    ];
    expect(computeNetWorth(accounts, [])).toEqual({
      assetsMinor: 15000,
      cardDebtMinor: 0,
      receivableMinor: 0,
      payableMinor: 0,
      netMinor: 15000,
    });
  });

  it('negatif bakiyeli banka hesabı olduğu gibi toplama girer', () => {
    const accounts = [
      account('nakit', 'cash', 10000),
      account('banka', 'bank', -3000),
    ];
    expect(computeNetWorth(accounts, [])).toEqual({
      assetsMinor: 7000,
      cardDebtMinor: 0,
      receivableMinor: 0,
      payableMinor: 0,
      netMinor: 7000,
    });
  });

  it('debts verilmeden eski sonuç', () => {
    const accounts = [account('nakit', 'cash', 100000)];
    expect(computeNetWorth(accounts, [])).toEqual({
      assetsMinor: 100000,
      cardDebtMinor: 0,
      receivableMinor: 0,
      payableMinor: 0,
      netMinor: 100000,
    });
  });

  it('alacak ekler', () => {
    const accounts = [account('nakit', 'cash', 100000)];
    expect(computeNetWorth(accounts, [], { receivableMinor: 25000, payableMinor: 0 })).toEqual({
      assetsMinor: 100000,
      cardDebtMinor: 0,
      receivableMinor: 25000,
      payableMinor: 0,
      netMinor: 125000,
    });
  });

  it('borç düşer', () => {
    const accounts = [account('nakit', 'cash', 100000)];
    expect(computeNetWorth(accounts, [], { receivableMinor: 0, payableMinor: 40000 })).toEqual({
      assetsMinor: 100000,
      cardDebtMinor: 0,
      receivableMinor: 0,
      payableMinor: 40000,
      netMinor: 60000,
    });
  });

  it('kişi hesabı accounts içinde olsa da çift sayılmaz', () => {
    const accounts = [
      account('nakit', 'cash', 50000),
      account('ahmet', 'person', 150000),
    ];
    expect(computeNetWorth(accounts, [], { receivableMinor: 150000, payableMinor: 0 })).toEqual({
      assetsMinor: 50000,
      cardDebtMinor: 0,
      receivableMinor: 150000,
      payableMinor: 0,
      netMinor: 200000,
    });
  });

  it('sonuç negatife düşebilir ("Eksidesiniz")', () => {
    const accounts = [account('nakit', 'cash', 10000)];
    expect(computeNetWorth(accounts, [], { receivableMinor: 0, payableMinor: 50000 })).toEqual({
      assetsMinor: 10000,
      cardDebtMinor: 0,
      receivableMinor: 0,
      payableMinor: 50000,
      netMinor: -40000,
    });
  });
});
