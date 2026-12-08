import { eq } from 'drizzle-orm';

import { accounts as accountsTable, recurringRules, transactions as transactionsTable } from '../../schema';
import { createAccount } from '../accounts';
import {
  confirmPending,
  createRule,
  pendingRules,
  processDueRules,
  skipPending,
} from '../recurring';
import { createTestDatabase } from '../testing/inMemoryDb';

const d = (iso: string) => new Date(`${iso}T00:00:00`);

async function setup() {
  const { db, sqlite } = createTestDatabase();
  const account = await createAccount(db, {
    name: 'Nakit',
    type: 'cash',
    openingBalanceMinor: 0,
  });
  return { db, sqlite, account };
}

describe('processDueRules', () => {
  it('sabit kural geriye dönük 3 ay → 3 işlem oluşturur, ikinci çağrı 0', async () => {
    const { db, account } = await setup();
    const rule = await createRule(db, {
      name: 'Kira',
      type: 'expense',
      accountId: account.id,
      amountMinor: 1500000,
      frequency: 'monthly',
      dayOfMonth: 15,
      nextDueDate: d('2026-01-15'),
    });

    const created = await processDueRules(db, d('2026-03-20'));
    expect(created).toBe(3);

    const txs = await db.select().from(transactionsTable).where(eq(transactionsTable.recurringRuleId, rule.id));
    expect(txs).toHaveLength(3);
    expect(txs.map((t) => t.amountMinor).sort((a, b) => a - b)).toEqual([1500000, 1500000, 1500000]);
    expect(txs.every((t) => t.type === 'expense')).toBe(true);
    expect(txs.every((t) => t.accountId === account.id)).toBe(true);
    expect(txs.every((t) => t.note === null || t.note === null)).toBe(true);

    // nextDueDate ilerledi
    const [fresh] = await db.select().from(recurringRules).where(eq(recurringRules.id, rule.id));
    expect(fresh.nextDueDate).toEqual(d('2026-04-15'));

    // idempotent
    const created2 = await processDueRules(db, d('2026-03-20'));
    expect(created2).toBe(0);
    const txs2 = await db.select().from(transactionsTable).where(eq(transactionsTable.recurringRuleId, rule.id));
    expect(txs2).toHaveLength(3);
  });

  it('değişken kural işlem oluşturmaz ama pending listesinde görünür', async () => {
    const { db, account } = await setup();
    await createRule(db, {
      name: 'Doğalgaz',
      type: 'expense',
      accountId: account.id,
      amountMinor: null,
      frequency: 'monthly',
      dayOfMonth: 10,
      nextDueDate: d('2026-03-10'),
    });

    const created = await processDueRules(db, d('2026-03-20'));
    expect(created).toBe(0);

    const pending = await pendingRules(db, d('2026-03-20'));
    expect(pending).toHaveLength(1);
    expect(pending[0].name).toBe('Doğalgaz');
  });

  it('sabit kural da pending listesine girmez (otomatik oluşturulur)', async () => {
    const { db, account } = await setup();
    await createRule(db, {
      name: 'Kira',
      type: 'expense',
      accountId: account.id,
      amountMinor: 1000,
      frequency: 'monthly',
      dayOfMonth: 10,
      nextDueDate: d('2026-03-10'),
    });
    const pending = await pendingRules(db, d('2026-03-20'));
    expect(pending).toHaveLength(0);
  });

  it('silinmiş hesaplı kural atlanır', async () => {
    const { db, account } = await setup();
    await db
      .update(accountsTable)
      .set({ deletedAt: d('2026-03-01') })
      .where(eq(accountsTable.id, account.id));

    const rule = await createRule(db, {
      name: 'Kira',
      type: 'expense',
      accountId: account.id,
      amountMinor: 50000,
      frequency: 'monthly',
      dayOfMonth: 1,
      nextDueDate: d('2026-03-01'),
    });

    const created = await processDueRules(db, d('2026-03-20'));
    expect(created).toBe(0);
    const txs = await db.select().from(transactionsTable).where(eq(transactionsTable.recurringRuleId, rule.id));
    expect(txs).toHaveLength(0);
  });

  it('endDate sonrası oluşmaz', async () => {
    const { db, account } = await setup();
    const rule = await createRule(db, {
      name: 'Abonelik',
      type: 'expense',
      accountId: account.id,
      amountMinor: 9900,
      frequency: 'monthly',
      dayOfMonth: 15,
      nextDueDate: d('2026-01-15'),
      endDate: d('2026-02-20'),
    });

    const created = await processDueRules(db, d('2026-06-01'));
    expect(created).toBe(2); // Jan, Feb (Mar endDate sonrası)

    const txs = await db.select().from(transactionsTable).where(eq(transactionsTable.recurringRuleId, rule.id));
    expect(txs).toHaveLength(2);
  });

  it('şablon (frequency null) hiç işlenmez', async () => {
    const { db, account } = await setup();
    const rule = await createRule(db, {
      name: 'Market şablonu',
      type: 'expense',
      accountId: account.id,
      amountMinor: 50000,
      frequency: null,
    });

    const created = await processDueRules(db, d('2026-03-20'));
    expect(created).toBe(0);
    const txs = await db.select().from(transactionsTable).where(eq(transactionsTable.recurringRuleId, rule.id));
    expect(txs).toHaveLength(0);
  });
});

describe('confirmPending / skipPending', () => {
  it('confirm tutarla işlem oluşturur ve kuralı bir dönem ilerletir', async () => {
    const { db, account } = await setup();
    const rule = await createRule(db, {
      name: 'Elektrik',
      type: 'expense',
      accountId: account.id,
      amountMinor: null,
      frequency: 'monthly',
      dayOfMonth: 5,
      nextDueDate: d('2026-03-05'),
      note: 'Sayaç',
    });

    const tx = await confirmPending(db, rule.id, d('2026-03-05'), { amountMinor: 43210 });
    expect(tx.amountMinor).toBe(43210);
    expect(tx.accountId).toBe(account.id);
    expect(tx.recurringRuleId).toBe(rule.id);
    expect(tx.note).toBe('Sayaç');
    expect(tx.date).toEqual(d('2026-03-05'));

    const [fresh] = await db.select().from(recurringRules).where(eq(recurringRules.id, rule.id));
    expect(fresh.nextDueDate).toEqual(d('2026-04-05'));
  });

  it('skip işlemsiz bir dönem ilerletir', async () => {
    const { db, account } = await setup();
    const rule = await createRule(db, {
      name: 'Su',
      type: 'expense',
      accountId: account.id,
      amountMinor: null,
      frequency: 'monthly',
      dayOfMonth: 5,
      nextDueDate: d('2026-03-05'),
    });

    await skipPending(db, rule.id);

    const txs = await db.select().from(transactionsTable).where(eq(transactionsTable.recurringRuleId, rule.id));
    expect(txs).toHaveLength(0);

    const [fresh] = await db.select().from(recurringRules).where(eq(recurringRules.id, rule.id));
    expect(fresh.nextDueDate).toEqual(d('2026-04-05'));
  });
});
