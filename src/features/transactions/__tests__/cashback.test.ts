import { matchTrashedCashback, splitCashback } from '../cashback';

type Row = {
  id: string;
  parentTransactionId: string | null;
  amountMinor: number;
};

const expense = (id: string, amountMinor = 40000): Row => ({
  id,
  parentTransactionId: null,
  amountMinor,
});

const cashback = (id: string, parentId: string, amountMinor = 1250): Row => ({
  id,
  parentTransactionId: parentId,
  amountMinor,
});

describe('splitCashback', () => {
  it('iade satırını görünür listeden çıkarıp ana gidere eşler', () => {
    const { visible, cashbackByParent } = splitCashback([
      expense('gider'),
      cashback('iade', 'gider'),
    ]);

    expect(visible.map((row) => row.id)).toEqual(['gider']);
    expect(cashbackByParent.get('gider')?.amountMinor).toBe(1250);
  });

  it('iadesi olmayan giderleri etkilemez', () => {
    const { visible, cashbackByParent } = splitCashback([
      expense('gider-1'),
      expense('gider-2', 9000),
    ]);

    expect(visible.map((row) => row.id)).toEqual(['gider-1', 'gider-2']);
    expect(cashbackByParent.size).toBe(0);
  });

  it('her iadeyi kendi ana giderine eşler', () => {
    const { visible, cashbackByParent } = splitCashback([
      expense('gider-1'),
      cashback('iade-1', 'gider-1', 1000),
      expense('gider-2'),
      cashback('iade-2', 'gider-2', 2000),
    ]);

    expect(visible.map((row) => row.id)).toEqual(['gider-1', 'gider-2']);
    expect(cashbackByParent.get('gider-1')?.amountMinor).toBe(1000);
    expect(cashbackByParent.get('gider-2')?.amountMinor).toBe(2000);
  });

  it('silinmiş ebeveynle gelen iade görünür satır olmaz', () => {
    // Silinenler listesinde ana gider ve iade birlikte gelir; yalnız ana gider satır olur.
    const { visible, cashbackByParent } = splitCashback([
      expense('silinmis-gider'),
      cashback('silinmis-iade', 'silinmis-gider'),
    ]);

    expect(visible).toHaveLength(1);
    expect(visible[0].id).toBe('silinmis-gider');
    expect(cashbackByParent.get('silinmis-gider')?.id).toBe('silinmis-iade');
  });

  it('silinmemiş ebeveynin iadesi listede tek başına görünmez', () => {
    // Formdan iade kaldırılınca yalnız iade silinir; ana gider silinenlerde değildir.
    const { visible, cashbackByParent } = splitCashback([cashback('yetim-iade', 'aktif-gider')]);

    expect(visible).toHaveLength(0);
    expect(cashbackByParent.has('aktif-gider')).toBe(true);
  });
});

type TrashedRow = {
  id: string;
  parentTransactionId: string | null;
  amountMinor: number;
  deletedAt: Date | string | null;
};

const trashedExpense = (
  id: string,
  deletedAt: Date | string,
  amountMinor = 40000,
): TrashedRow => ({ id, parentTransactionId: null, amountMinor, deletedAt });

const trashedCashback = (
  id: string,
  parentId: string,
  deletedAt: Date | string,
  amountMinor = 1250,
): TrashedRow => ({ id, parentTransactionId: parentId, amountMinor, deletedAt });

describe('matchTrashedCashback', () => {
  it('aynı damgalı iade ana giderle eşlenir', () => {
    const at = '2026-06-10T12:00:00.000Z';
    const { visible, cashbackByParent } = matchTrashedCashback([
      trashedExpense('gider', at),
      trashedCashback('iade', 'gider', at),
    ]);

    expect(visible.map((row) => row.id)).toEqual(['gider']);
    expect(cashbackByParent.get('gider')?.id).toBe('iade');
  });

  it('farklı damgalı eski iade eşlenmez', () => {
    const { visible, cashbackByParent } = matchTrashedCashback([
      trashedExpense('gider', '2026-06-10T12:00:00.000Z'),
      // Formdan kaldırılıp tekrar eklenen eski iadenin silme damgası farklıdır.
      trashedCashback('eski-iade', 'gider', '2026-06-01T09:00:00.000Z'),
    ]);

    expect(visible.map((row) => row.id)).toEqual(['gider']);
    expect(cashbackByParent.has('gider')).toBe(false);
  });

  it('ikisi birlikte varsa aynı damgalı olan seçilir (sıra hangi olursa olsun)', () => {
    const parentAt = '2026-06-10T12:00:00.000Z';
    const oldAt = '2026-06-01T09:00:00.000Z';

    const first = matchTrashedCashback([
      trashedExpense('gider', parentAt),
      trashedCashback('eski-iade', 'gider', oldAt, 500),
      trashedCashback('yeni-iade', 'gider', parentAt, 1250),
    ]);
    expect(first.visible.map((row) => row.id)).toEqual(['gider']);
    expect(first.cashbackByParent.get('gider')?.id).toBe('yeni-iade');
    expect(first.cashbackByParent.get('gider')?.amountMinor).toBe(1250);

    const reversed = matchTrashedCashback([
      trashedExpense('gider', parentAt),
      trashedCashback('yeni-iade', 'gider', parentAt, 1250),
      trashedCashback('eski-iade', 'gider', oldAt, 500),
    ]);
    expect(reversed.visible.map((row) => row.id)).toEqual(['gider']);
    expect(reversed.cashbackByParent.get('gider')?.id).toBe('yeni-iade');
    expect(reversed.cashbackByParent.get('gider')?.amountMinor).toBe(1250);
  });

  it('ebeyveyni olmayan iade gizlenir ve eşlenmez', () => {
    const { visible, cashbackByParent } = matchTrashedCashback([
      trashedCashback('yetim-iade', 'aktif-gider', '2026-06-10T12:00:00.000Z'),
    ]);

    expect(visible).toHaveLength(0);
    expect(cashbackByParent.size).toBe(0);
  });

  it('Date ve string damga karışık gelse de çalışır', () => {
    const at = '2026-06-10T12:00:00.000Z';
    const { visible, cashbackByParent } = matchTrashedCashback([
      trashedExpense('gider', new Date(at)),
      trashedCashback('iade', 'gider', at),
    ]);

    expect(visible.map((row) => row.id)).toEqual(['gider']);
    expect(cashbackByParent.get('gider')?.id).toBe('iade');
  });
});
