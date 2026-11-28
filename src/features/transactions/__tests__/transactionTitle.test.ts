import type { DebtMoveKind } from '../../../domain/debts';
import type { TransactionType } from '../../../domain/types';
import { buildSplitCategoryNames, transactionTitle } from '../transactionTitle';

function txn(id: string, overrides: Partial<{
  type: TransactionType;
  accountId: string;
  toAccountId: string | null;
  categoryId: string | null;
  debtKind?: DebtMoveKind | null;
}> = {}) {
  return {
    id,
    type: 'expense' as const,
    accountId: 'nakit',
    toAccountId: null,
    categoryId: null,
    ...overrides,
  };
}

const accountNames = new Map([
  ['nakit', 'Deneme'],
  ['cuzdan', 'Cüzdan'],
]);
const categoryNames = new Map([
  ['market', 'Market'],
  ['diger', 'Diğer'],
]);

describe('transactionTitle', () => {
  it('kategori adını başlık yapar', () => {
    expect(transactionTitle(txn('1', { categoryId: 'market' }), accountNames, categoryNames, new Map())).toBe(
      'Market',
    );
  });

  it('bölünmüş işlemde alt kalem kategorilerini ortak biçimde gösterir', () => {
    const splits = new Map([
      ['1', ['Market', 'Diğer']],
      ['2', ['Market']],
      ['3', ['Market', 'Diğer', 'Ulaşım']],
      ['4', []],
    ]);
    expect(transactionTitle(txn('1'), accountNames, categoryNames, splits)).toBe('Market + Diğer');
    expect(transactionTitle(txn('2'), accountNames, categoryNames, splits)).toBe('Market');
    expect(transactionTitle(txn('3'), accountNames, categoryNames, splits)).toBe(
      'Market + 2 kategori',
    );
    expect(transactionTitle(txn('4'), accountNames, categoryNames, splits)).toBe('Kategorisiz');
  });

  it('transferlerde kaynak ve hedef hesap adını gösterir', () => {
    const title = transactionTitle(
      txn('1', { type: 'transfer', accountId: 'nakit', toAccountId: 'cuzdan' }),
      accountNames,
      categoryNames,
      new Map(),
    );
    expect(title).toBe('Deneme → Cüzdan');
  });

  it('borç hareketlerinde kişi adıyla okunur başlık üretir', () => {
    const names = new Map([
      ['nakit', 'Deneme'],
      ['ahmet', 'Ahmet'],
    ]);
    const people = new Set(['ahmet']);
    const cases: Array<[DebtMoveKind, string]> = [
      ['payment_made', 'Ahmetʼe ödeme yapıldı'],
      ['lend', 'Ahmetʼe borç verildi'],
      ['payment_received', 'Ahmetʼten ödeme alındı'],
      ['borrow', 'Ahmetʼten borç alındı'],
    ];

    for (const [kind, expected] of cases) {
      const toPerson = kind === 'lend' || kind === 'payment_made';
      const title = transactionTitle(
        txn('1', {
          type: 'transfer',
          accountId: toPerson ? 'nakit' : 'ahmet',
          toAccountId: toPerson ? 'ahmet' : 'nakit',
          debtKind: kind,
        }),
        names,
        categoryNames,
        new Map(),
        people,
      );
      expect(title).toBe(expected);
    }
  });

  it('borç türü olmayan kişi transferlerinde genel transfer başlığı kalır', () => {
    expect(
      transactionTitle(
        txn('1', { type: 'transfer', accountId: 'nakit', toAccountId: 'ahmet' }),
        new Map([
          ['nakit', 'Deneme'],
          ['ahmet', 'Ahmet'],
        ]),
        categoryNames,
        new Map(),
        new Set(['ahmet']),
      ),
    ).toBe('Deneme → Ahmet');
  });

  it('kayıtlı olmayan kategori ve hesaplar için Türkçe varsayılan kullanır', () => {
    expect(transactionTitle(txn('1', { categoryId: 'yok' }), accountNames, categoryNames, new Map())).toBe(
      'Kategorisiz',
    );
    expect(
      transactionTitle(
        txn('1', { type: 'transfer', toAccountId: 'yok' }),
        accountNames,
        categoryNames,
        new Map(),
      ),
    ).toBe('Deneme → ?');
  });
});

describe('buildSplitCategoryNames', () => {
  it('silinmiş satırları saymaz, tekrar eden kategorileri bir kez alır', () => {
    const splits = [
      { transactionId: '1', categoryId: 'market', deletedAt: null },
      { transactionId: '1', categoryId: 'market', deletedAt: null },
      { transactionId: '1', categoryId: 'diger', deletedAt: null },
      { transactionId: '1', categoryId: 'yok', deletedAt: null },
      { transactionId: '2', categoryId: 'market', deletedAt: null },
      { transactionId: '1', categoryId: 'market', deletedAt: new Date(2026, 0, 20) },
    ];

    const result = buildSplitCategoryNames(splits, categoryNames);

    expect(result.get('1')).toEqual(['Market', 'Diğer', 'Kategorisiz']);
    expect(result.get('2')).toEqual(['Market']);
  });

  it('kategori seçilmemiş satır için Kategorisiz yazar', () => {
    const result = buildSplitCategoryNames(
      [{ transactionId: '1', categoryId: null, deletedAt: null }],
      categoryNames,
    );
    expect(result.get('1')).toEqual(['Kategorisiz']);
  });
});
