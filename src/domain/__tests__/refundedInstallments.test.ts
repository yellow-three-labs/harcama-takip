import { format } from 'date-fns';

import { buildInstallmentSchedule, cancelInstallmentPlan } from '../installments';
import {
  activeCardInstallmentPlanIds,
  refundedInstallmentEntries,
  type RefundItem,
  type RefundPlan,
  type RefundPurchase,
} from '../refundedInstallments';

const today = new Date(2026, 9, 20); // 20 Ekim 2026: Eylül ve Ekim kesimleri ödendi.

function schedule(totalMinor: number, count: number, interestMinor = 0) {
  return buildInstallmentSchedule({
    totalMinor,
    count,
    interestMinor,
    statementDay: 15,
    purchaseDate: new Date(2026, 8, 10),
  });
}

function purchase(overrides: Partial<RefundPurchase> = {}): RefundPurchase {
  return {
    id: 'islem-1',
    type: 'expense',
    accountId: 'kart-1',
    amountMinor: 600000,
    categoryId: 'market',
    date: new Date(2026, 8, 10),
    deletedAt: today,
    installmentPlanId: 'plan-1',
    ...overrides,
  };
}

function plan(overrides: Partial<RefundPlan> = {}): RefundPlan {
  return { id: 'plan-1', cancelledAt: today, ...overrides };
}

function items(scheduleItems: ReturnType<typeof schedule>): RefundItem[] {
  return scheduleItems.map((item) => ({
    planId: 'plan-1',
    amountMinor: item.amountMinor,
    interestMinor: item.interestMinor,
    statementDate: item.statementDate,
  }));
}

function summary(entries: ReturnType<typeof refundedInstallmentEntries>) {
  return entries.map((entry) => ({
    date: format(entry.date, 'yyyy-MM-dd'),
    amountMinor: entry.amountMinor,
  }));
}

describe('refundedInstallmentEntries', () => {
  it('iade modunda yalnızca ödenmiş taksitleri kendi kesim ayına yazar', () => {
    const scheduleItems = schedule(600000, 6);
    const reversals = cancelInstallmentPlan(scheduleItems, 2).map((item) => ({
      planId: 'plan-1',
      amountMinor: item.amountMinor,
      interestMinor: item.interestMinor,
      statementDate: item.statementDate,
    }));

    const entries = refundedInstallmentEntries(
      [purchase()],
      [plan()],
      [...items(scheduleItems), ...reversals],
    );

    expect(summary(entries)).toEqual([
      { date: '2026-09-15', amountMinor: 100000 },
      { date: '2026-10-15', amountMinor: 100000 },
    ]);
    expect(entries.every((entry) => entry.type === 'expense')).toBe(true);
    expect(entries.every((entry) => entry.accountId === 'kart-1')).toBe(true);
    expect(entries.every((entry) => entry.categoryId === 'market')).toBe(true);
  });

  it('vade farkını ödenmiş taksitlerle birlikte taşır', () => {
    const scheduleItems = schedule(600000, 6, 30000);
    const reversals = cancelInstallmentPlan(scheduleItems, 2).map((item) => ({
      planId: 'plan-1',
      amountMinor: item.amountMinor,
      interestMinor: item.interestMinor,
      statementDate: item.statementDate,
    }));

    const entries = refundedInstallmentEntries(
      [purchase()],
      [plan()],
      [...items(scheduleItems), ...reversals],
    );

    expect(summary(entries)).toEqual([
      { date: '2026-09-15', amountMinor: 105000 },
      { date: '2026-10-15', amountMinor: 105000 },
    ]);
    expect(entries.reduce((total, entry) => total + entry.amountMinor, 0)).toBe(210000);
  });

  it('kuruş artığını ilk taksitte korur ve toplamı ödenmiş kısma eşitler', () => {
    const scheduleItems = schedule(700005, 7);
    const reversals = cancelInstallmentPlan(scheduleItems, 2).map((item) => ({
      planId: 'plan-1',
      amountMinor: item.amountMinor,
      interestMinor: item.interestMinor,
      statementDate: item.statementDate,
    }));

    const entries = refundedInstallmentEntries(
      [purchase({ amountMinor: 700005 })],
      [plan()],
      [...items(scheduleItems), ...reversals],
    );

    expect(summary(entries)).toEqual([
      { date: '2026-09-15', amountMinor: 100005 },
      { date: '2026-10-15', amountMinor: 100000 },
    ]);
    expect(entries.reduce((total, entry) => total + entry.amountMinor, 0)).toBe(200005);
  });

  it('"tamamen sil" modunda (plan iade işaretsiz) hiç giriş üretmez', () => {
    const scheduleItems = schedule(600000, 6);

    const entries = refundedInstallmentEntries(
      [purchase()],
      [plan({ cancelledAt: null })],
      items(scheduleItems),
    );

    expect(entries).toEqual([]);
  });

  it('işlemi silinmemişse plan iade işaretli olsa da giriş üretmez', () => {
    const scheduleItems = schedule(600000, 6);

    const entries = refundedInstallmentEntries(
      [purchase({ deletedAt: null })],
      [plan()],
      items(scheduleItems),
    );

    expect(entries).toEqual([]);
  });

  it('silinmiş kalemleri yok sayar', () => {
    const scheduleItems = schedule(600000, 6);
    const reversals = cancelInstallmentPlan(scheduleItems, 2).map((item) => ({
      planId: 'plan-1',
      amountMinor: item.amountMinor,
      interestMinor: item.interestMinor,
      statementDate: item.statementDate,
    }));

    const entries = refundedInstallmentEntries(
      [purchase()],
      [plan()],
      [...items(scheduleItems), ...reversals].map((item) => ({ ...item, deletedAt: today })),
    );

    expect(entries).toEqual([]);
  });
});

describe('activeCardInstallmentPlanIds', () => {
  it('aktif alışverişin planını karta sayar', () => {
    expect(activeCardInstallmentPlanIds([purchase({ deletedAt: null })], [plan({ cancelledAt: null })])).toEqual(
      new Set(['plan-1']),
    );
  });

  it('iade edilmiş silinmiş alışverişin planını karta sayar', () => {
    expect(activeCardInstallmentPlanIds([purchase()], [plan()])).toEqual(new Set(['plan-1']));
  });

  it('tamamen silinmiş alışverişin planını karta saymaz', () => {
    expect(activeCardInstallmentPlanIds([purchase()], [plan({ cancelledAt: null })])).toEqual(
      new Set(),
    );
  });

  it('silinmiş planı ve plandan bağımsız alışverişi yok sayar', () => {
    expect(
      activeCardInstallmentPlanIds(
        [purchase({ deletedAt: null }), purchase({ installmentPlanId: null })],
        [plan({ deletedAt: today })],
      ),
    ).toEqual(new Set());
  });
});
