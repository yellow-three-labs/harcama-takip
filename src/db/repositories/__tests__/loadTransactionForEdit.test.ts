import { eq } from 'drizzle-orm';

import {
  installmentPlans as plansTable,
  transactionSplits as splitsTable,
  transactions as transactionsTable,
} from '../../schema';
import { createAccount } from '../accounts';
import { createTransaction, loadTransactionForEdit } from '../transactions';
import { createTestDatabase } from '../testing/inMemoryDb';

describe('loadTransactionForEdit — repository', () => {
  it('taksitli işlemde planın taksit sayısını ve vade farkını döndürür', async () => {
    const { db } = createTestDatabase();
    const card = await createAccount(db, {
      name: 'Bonus',
      type: 'credit_card',
      statementDay: 20,
      dueDay: 25,
      creditLimitMinor: 500000,
    });
    const transaction = await createTransaction(db, {
      type: 'expense',
      accountId: card.id,
      amountMinor: 600000,
      date: new Date(2026, 0, 10),
      installment: { count: 6, interestMinor: 12000 },
    });

    const loaded = await loadTransactionForEdit(db, transaction.id);

    expect(loaded?.transaction.id).toBe(transaction.id);
    expect(loaded?.splits).toEqual([]);
    expect(loaded?.plan).toMatchObject({ count: 6, interestMinor: 12000 });
  });

  it('bölünmüş işlemde yalnız silinmemiş satırları döndürür', async () => {
    const { db } = createTestDatabase();
    const account = await createAccount(db, { name: 'Nakit', type: 'cash' });
    const transaction = await createTransaction(db, {
      type: 'expense',
      accountId: account.id,
      amountMinor: 5000,
      splits: [
        { categoryId: 'market', amountMinor: 3000 },
        { categoryId: null, amountMinor: 2000 },
      ],
    });
    const splits = await db
      .select()
      .from(splitsTable)
      .where(eq(splitsTable.transactionId, transaction.id));
    const deleted = splits.find((split) => split.amountMinor === 2000)!;
    await db
      .update(splitsTable)
      .set({ deletedAt: new Date(2026, 0, 20) })
      .where(eq(splitsTable.id, deleted.id));

    const loaded = await loadTransactionForEdit(db, transaction.id);

    expect(loaded?.splits.map((split) => split.amountMinor)).toEqual([3000]);
    expect(loaded?.plan).toBeNull();
  });

  it('silinmiş planı ve silinmiş işlemi döndürmez', async () => {
    const { db } = createTestDatabase();
    const card = await createAccount(db, {
      name: 'Bonus',
      type: 'credit_card',
      statementDay: 20,
      dueDay: 25,
      creditLimitMinor: 500000,
    });
    const transaction = await createTransaction(db, {
      type: 'expense',
      accountId: card.id,
      amountMinor: 90000,
      date: new Date(2026, 0, 10),
      installment: { count: 3, interestMinor: 3000 },
    });
    const [plan] = await db.select().from(plansTable);

    await db
      .update(plansTable)
      .set({ deletedAt: new Date(2026, 0, 20) })
      .where(eq(plansTable.id, plan.id));

    const loaded = await loadTransactionForEdit(db, transaction.id);
    expect(loaded?.plan).toBeNull();

    await db
      .update(transactionsTable)
      .set({ deletedAt: new Date(2026, 0, 21) })
      .where(eq(transactionsTable.id, transaction.id));
    expect(await loadTransactionForEdit(db, transaction.id)).toBeNull();
  });

  it('başka işlemin aktif planını karıştırmaz', async () => {
    const { db } = createTestDatabase();
    const card = await createAccount(db, {
      name: 'Bonus',
      type: 'credit_card',
      statementDay: 20,
      dueDay: 25,
      creditLimitMinor: 500000,
    });
    const plain = await createTransaction(db, {
      type: 'expense',
      accountId: card.id,
      amountMinor: 1000,
    });
    await createTransaction(db, {
      type: 'expense',
      accountId: card.id,
      amountMinor: 2000,
      date: new Date(2026, 0, 10),
      installment: { count: 3 },
    });

    const loaded = await loadTransactionForEdit(db, plain.id);

    expect(loaded?.plan).toBeNull();
    expect(loaded?.splits).toEqual([]);
  });

  it('olmayan işlem için null döndürür', async () => {
    const { db } = createTestDatabase();
    expect(await loadTransactionForEdit(db, 'yok')).toBeNull();
  });
});
