import {
  debtAccountEffectLabels,
  debtBalanceAfter,
  debtMoveForSide,
  debtOverpaymentMinor,
  openingBalanceForDebt,
  summarizeDebts,
  type DebtEntry,
  type DebtPerson,
} from '../debts';

function person(
  id: string,
  name: string,
  openingBalanceMinor = 0,
  openingDate: Date | string | null = null,
): DebtPerson {
  return { id, name, openingBalanceMinor, openingDate };
}

function entry(
  id: string,
  accountId: string,
  toAccountId: string | null,
  amountMinor: number,
  date: Date,
): DebtEntry {
  return { id, type: 'transfer', accountId, toAccountId, amountMinor, date };
}

const ahmet = person('ahmet', 'Ahmet');
const ayse = person('ayse', 'Ayşe', -30000);
const mehmet = person('mehmet', 'Mehmet');

describe('summarizeDebts', () => {
  it('pozitif bakiyeyi alacak, negatif bakiyeyi borç olarak toplar', () => {
    const entries = [
      entry('1', 'banka', 'ahmet', 150000, new Date('2026-01-05')),
      entry('2', 'ayse', 'banka', 50000, new Date('2026-01-06')),
      entry('3', 'mehmet', 'banka', 20000, new Date('2026-01-07')),
      entry('4', 'banka', 'mehmet', 20000, new Date('2026-01-08')),
    ];

    const result = summarizeDebts([ahmet, ayse, mehmet], entries);

    expect(result.receivableMinor).toBe(150000);
    expect(result.payableMinor).toBe(80000);
    expect(result.receivables.map((row) => row.id)).toEqual(['ahmet']);
    expect(result.payables.map((row) => row.id)).toEqual(['ayse']);
    expect(result.closed.map((row) => row.id)).toEqual(['mehmet']);
  });

  it('açılış bakiyesini transferlerle birlikte hesaplar', () => {
    const entries = [
      entry('1', 'banka', 'ahmet', 100000, new Date('2026-01-05')),
      entry('2', 'ahmet', 'banka', 40000, new Date('2026-01-09')),
    ];

    const result = summarizeDebts([person('ahmet', 'Ahmet', 20000)], entries);

    expect(result.receivables[0].balanceMinor).toBe(80000);
    expect(result.receivableMinor).toBe(80000);
  });

  it('son hareket tarihini kaydeder ve grupları tutara göre sıralar', () => {
    const entries = [
      entry('1', 'banka', 'ahmet', 10000, new Date('2026-01-02')),
      entry('2', 'ayse', 'banka', 10000, new Date('2026-01-03')),
    ];
    const people = [
      person('ahmet', 'Ahmet'),
      person('ayse', 'Ayşe', -30000),
      person('mehmet', 'Mehmet'),
    ];

    const result = summarizeDebts(people, entries);

    expect(result.receivables[0].lastActivity?.toISOString()).toBe(
      new Date('2026-01-02').toISOString(),
    );
    expect(result.closed[0].lastActivity).toBeNull();
    expect(result.payables[0].balanceMinor).toBe(-40000);
  });

  it('eski borcun tarihini son hareket adayı olarak sayar', () => {
    const openingDate = new Date('2026-11-28');
    const result = summarizeDebts(
      [person('ahmet', 'Ahmet', 200000, openingDate)],
      [entry('1', 'banka', 'ahmet', 50000, new Date('2026-11-20'))],
    );

    expect(result.receivables[0].lastActivity?.toISOString()).toBe(openingDate.toISOString());
  });

  it('daha yeni hareket varsa eski borç tarihini geçersiz kılar', () => {
    const result = summarizeDebts(
      [person('ahmet', 'Ahmet', 200000, '2026-11-28')],
      [entry('1', 'banka', 'ahmet', 50000, new Date('2026-11-30'))],
    );

    expect(result.receivables[0].lastActivity?.toISOString()).toBe(
      new Date('2026-11-30').toISOString(),
    );
  });

  it('açılış bakiyesi sıfırsa eski borç tarihini saymaz', () => {
    const result = summarizeDebts(
      [person('ahmet', 'Ahmet', 0, new Date('2026-11-28'))],
      [],
    );

    expect(result.closed[0].lastActivity).toBeNull();
  });

  it('silinmiş hareketleri saymaz', () => {
    const entries = [
      { ...entry('1', 'banka', 'ahmet', 10000, new Date('2026-01-02')), deletedAt: new Date() },
      entry('2', 'banka', 'ahmet', 5000, new Date('2026-01-04')),
    ];

    const result = summarizeDebts([ahmet], entries);

    expect(result.receivables[0].balanceMinor).toBe(5000);
    expect(result.receivables[0].lastActivity?.toISOString()).toBe(
      new Date('2026-01-04').toISOString(),
    );
  });
});

describe('borç hareketi yönü', () => {
  it('mevcut durum yönünü açılış bakiyesine çevirir', () => {
    expect(openingBalanceForDebt('owed_to_me', 30000)).toBe(30000);
    expect(openingBalanceForDebt('i_owe', 30000)).toBe(-30000);
    expect(openingBalanceForDebt('owed_to_me', 0)).toBe(0);
  });

  it('mevcut durum yönünü borç hareketi niyetine çevirir', () => {
    expect(debtMoveForSide('owed_to_me')).toBe('lend');
    expect(debtMoveForSide('i_owe')).toBe('borrow');
  });

  it('kişiye giden transfer bakiyeyi artırır, kişiden gelen azaltır', () => {
    expect(debtBalanceAfter(0, 'to_person', 100000)).toBe(100000);
    expect(debtBalanceAfter(100000, 'from_person', 40000)).toBe(60000);
    expect(debtBalanceAfter(0, 'from_person', 50000)).toBe(-50000);
    expect(debtBalanceAfter(-50000, 'to_person', 50000)).toBe(0);
  });

  it('yalnız ödemelerde borçtan fazlasını bildirir', () => {
    expect(debtOverpaymentMinor(60000, 'payment_received', 40000)).toBe(0);
    expect(debtOverpaymentMinor(60000, 'payment_received', 70000)).toBe(10000);
    expect(debtOverpaymentMinor(-50000, 'payment_made', 50000)).toBe(0);
    expect(debtOverpaymentMinor(-50000, 'payment_made', 70000)).toBe(20000);
    expect(debtOverpaymentMinor(0, 'lend', 70000)).toBe(0);
    expect(debtOverpaymentMinor(100000, 'borrow', 70000)).toBe(0);
  });
});

describe('debtAccountEffectLabels', () => {
  it('bana borçlu yönünde hesaptan düşmeyi söyler', () => {
    expect(debtAccountEffectLabels('owed_to_me')).toEqual({
      affect: 'Hesabımdan düşülsün',
      keep: 'Hesabımdan düşülmesin',
    });
  });

  it('ben borçluyum yönünde hesaba eklemeyi söyler', () => {
    expect(debtAccountEffectLabels('i_owe')).toEqual({
      affect: 'Hesabıma eklensin',
      keep: 'Hesabıma eklenmesin',
    });
  });
});
