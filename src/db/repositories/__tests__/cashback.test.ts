import { eq } from 'drizzle-orm';

import { computeBalance } from '../../../domain/balance';
import { monthlyTotals } from '../../../domain/reports';
import {
  accounts as accountsTable,
  categories as categoriesTable,
  transactions as transactionsTable,
} from '../../schema';
import { createAccount, purgeAccount, restoreAccount, trashAccount } from '../accounts';
import {
  CASHBACK_CATEGORY_NAME,
  createTransaction,
  listTransactions,
  loadTransactionForEdit,
  purgeTransaction,
  restoreTransaction,
  softDeleteTransaction,
  transactionInputSchema,
  updateTransaction,
} from '../transactions';
import { createTestDatabase, rawDeletedAt, rowCount, timestamp } from '../testing/inMemoryDb';

const day = new Date(2026, 0, 10);

async function cashbackRows(db: Parameters<typeof listTransactions>[0], parentId: string) {
  const rows = await db.select().from(transactionsTable);
  return rows.filter((row) => row.parentTransactionId === parentId);
}

async function setup() {
  const { db, sqlite } = createTestDatabase();
  const account = await createAccount(db, {
    name: 'Papara',
    type: 'bank',
    openingBalanceMinor: 100000,
  });
  return { db, sqlite, account };
}

describe('nakit iade — oluşturma', () => {
  it('giderle aynı hesap ve tarihte bağlı bir gelir işlemi oluşturur', async () => {
    const { db, account } = await setup();

    const expense = await createTransaction(db, {
      type: 'expense',
      accountId: account.id,
      amountMinor: 40000,
      date: day,
      cashbackMinor: 1250,
    });

    const children = await cashbackRows(db, expense.id);
    expect(children).toHaveLength(1);
    const cashback = children[0];
    expect(cashback.type).toBe('income');
    expect(cashback.amountMinor).toBe(1250);
    expect(cashback.accountId).toBe(account.id);
    expect(cashback.date.getTime()).toBe(expense.date.getTime());

    const [category] = await db
      .select()
      .from(categoriesTable)
      .where(eq(categoriesTable.id, cashback.categoryId!));
    expect(category.name).toBe(CASHBACK_CATEGORY_NAME);
    expect(category.icon).toBe('💸');
  });

  it('nakit iade kategorisini bir kez oluşturur ve bakiyeye gelir yazar', async () => {
    const { db, account } = await setup();

    await createTransaction(db, {
      type: 'expense',
      accountId: account.id,
      amountMinor: 10000,
      date: day,
      cashbackMinor: 500,
    });
    await createTransaction(db, {
      type: 'expense',
      accountId: account.id,
      amountMinor: 20000,
      date: day,
      cashbackMinor: 700,
    });

    const categories = await db
      .select()
      .from(categoriesTable)
      .where(eq(categoriesTable.name, CASHBACK_CATEGORY_NAME));
    expect(categories).toHaveLength(1);

    const active = await listTransactions(db);
    expect(
      computeBalance(account.openingBalanceMinor, active, account.id),
    ).toBe(100000 - 10000 + 500 - 20000 + 700);
  });

  it('raporda gideri tam, iadeyi gelir olarak sayar', async () => {
    const { db, account } = await setup();
    await createTransaction(db, {
      type: 'expense',
      accountId: account.id,
      amountMinor: 40000,
      date: day,
      cashbackMinor: 1250,
    });

    const totals = monthlyTotals(await listTransactions(db), '2026-01');
    expect(totals).toEqual({ incomeMinor: 1250, expenseMinor: 40000 });
  });

  it('tutar kadar iadeye izin verir, fazlasını ve gider dışı türleri reddeder', () => {
    const base = {
      accountId: 'a',
      amountMinor: 1000,
      date: day,
    };
    expect(() =>
      transactionInputSchema.parse({ ...base, type: 'expense', cashbackMinor: 1000 }),
    ).not.toThrow();
    expect(() =>
      transactionInputSchema.parse({ ...base, type: 'expense', cashbackMinor: 1001 }),
    ).toThrow(/giderden büyük olamaz/);
    expect(() =>
      transactionInputSchema.parse({ ...base, type: 'income', cashbackMinor: 100 }),
    ).toThrow(/yalnızca gider/);
    expect(() =>
      transactionInputSchema.parse({
        ...base,
        type: 'transfer',
        toAccountId: 'b',
        cashbackMinor: 100,
      }),
    ).toThrow(/yalnızca gider/);
  });
});

describe('nakit iade — güncelleme', () => {
  it('iade tutarını günceller', async () => {
    const { db, account } = await setup();
    const expense = await createTransaction(db, {
      type: 'expense',
      accountId: account.id,
      amountMinor: 40000,
      date: day,
      cashbackMinor: 1250,
    });

    await updateTransaction(db, expense.id, {
      type: 'expense',
      accountId: account.id,
      amountMinor: 50000,
      date: day,
      cashbackMinor: 1500,
    });

    const [cashback] = await cashbackRows(db, expense.id);
    expect(cashback.amountMinor).toBe(1500);
    expect(cashback.deletedAt).toBeNull();
  });

  it('hesap ve tarih değişince iadeyi de taşır', async () => {
    const { db, account } = await setup();
    const other = await createAccount(db, { name: 'Nakit', type: 'cash' });
    const expense = await createTransaction(db, {
      type: 'expense',
      accountId: account.id,
      amountMinor: 40000,
      date: day,
      cashbackMinor: 1250,
    });
    const newDate = new Date(2026, 1, 5);

    await updateTransaction(db, expense.id, {
      type: 'expense',
      accountId: other.id,
      amountMinor: 40000,
      date: newDate,
      cashbackMinor: 1250,
    });

    const [cashback] = await cashbackRows(db, expense.id);
    expect(cashback.accountId).toBe(other.id);
    expect(cashback.date.getTime()).toBe(newDate.getTime());
  });

  it('iade kapatılınca bağlı geliri yumuşak siler', async () => {
    const { db, sqlite, account } = await setup();
    const expense = await createTransaction(db, {
      type: 'expense',
      accountId: account.id,
      amountMinor: 40000,
      date: day,
      cashbackMinor: 1250,
    });
    const [before] = await cashbackRows(db, expense.id);

    await updateTransaction(db, expense.id, {
      type: 'expense',
      accountId: account.id,
      amountMinor: 40000,
      date: day,
      cashbackMinor: null,
    });

    expect(rawDeletedAt(sqlite, 'transactions', before.id)).not.toBeNull();
    expect(await listTransactions(db)).toHaveLength(1);
  });

  it('iade alanı gönderilmezse mevcut iade korunur', async () => {
    const { db, account } = await setup();
    const expense = await createTransaction(db, {
      type: 'expense',
      accountId: account.id,
      amountMinor: 40000,
      date: day,
      cashbackMinor: 1250,
    });

    await updateTransaction(db, expense.id, {
      type: 'expense',
      accountId: account.id,
      amountMinor: 40000,
      date: day,
      note: 'sadece not',
    });

    const [cashback] = await cashbackRows(db, expense.id);
    expect(cashback.amountMinor).toBe(1250);
    expect(cashback.deletedAt).toBeNull();
  });
});

describe('nakit iade — silme ve geri alma', () => {
  it('gider silinince iade aynı damgayla silinir, geri alınınca birlikte döner', async () => {
    const { db, sqlite, account } = await setup();
    const expense = await createTransaction(db, {
      type: 'expense',
      accountId: account.id,
      amountMinor: 40000,
      date: day,
      cashbackMinor: 1250,
    });
    const [cashback] = await cashbackRows(db, expense.id);
    const before = computeBalance(
      account.openingBalanceMinor,
      await listTransactions(db),
      account.id,
    );

    await softDeleteTransaction(db, expense.id, day);
    expect(await listTransactions(db)).toHaveLength(0);
    expect(rawDeletedAt(sqlite, 'transactions', cashback.id)).toBe(timestamp(day));

    await restoreTransaction(db, expense.id, new Date());
    expect(await listTransactions(db)).toHaveLength(2);
    expect(
      computeBalance(account.openingBalanceMinor, await listTransactions(db), account.id),
    ).toBe(before);
  });

  it('iade kendi başına geri alınamaz; önce gider istenir', async () => {
    const { db, account } = await setup();
    const expense = await createTransaction(db, {
      type: 'expense',
      accountId: account.id,
      amountMinor: 40000,
      date: day,
      cashbackMinor: 1250,
    });
    const [cashback] = await cashbackRows(db, expense.id);
    await softDeleteTransaction(db, expense.id, day);

    await expect(restoreTransaction(db, cashback.id)).rejects.toThrow(/Önce gideri/);
  });

  it.each(['erase', 'refund'] as const)(
    'taksitli gider %s modunda silinince iade de kalkar',
    async (mode) => {
      const { db, account } = await setup();
      const card = await createAccount(db, {
        name: 'Kart',
        type: 'credit_card',
        statementDay: 20,
        dueDay: 10,
        creditLimitMinor: 1000000,
      });
      const expense = await createTransaction(db, {
        type: 'expense',
        accountId: card.id,
        amountMinor: 60000,
        date: day,
        installment: { count: 3 },
        cashbackMinor: 1000,
      });
      expect(await listTransactions(db)).toHaveLength(2);

      await softDeleteTransaction(db, expense.id, new Date(2026, 0, 25), mode);
      expect(await listTransactions(db)).toHaveLength(0);
    },
  );

  it('kalıcı silme iadeyi de fiziksel olarak kaldırır', async () => {
    const { db, sqlite, account } = await setup();
    const expense = await createTransaction(db, {
      type: 'expense',
      accountId: account.id,
      amountMinor: 40000,
      date: day,
      cashbackMinor: 1250,
    });

    await softDeleteTransaction(db, expense.id, day);
    await purgeTransaction(db, expense.id);

    expect(rowCount(sqlite, 'transactions')).toBe(0);
  });
});

describe('nakit iade — düzenleme', () => {
  it('gider formunda mevcut iadeyi verir; iade satırı gider formunu açar', async () => {
    const { db, account } = await setup();
    const expense = await createTransaction(db, {
      type: 'expense',
      accountId: account.id,
      amountMinor: 40000,
      date: day,
      cashbackMinor: 1250,
    });
    const [cashback] = await cashbackRows(db, expense.id);

    const fromExpense = await loadTransactionForEdit(db, expense.id);
    expect(fromExpense?.cashback?.amountMinor).toBe(1250);

    const fromCashback = await loadTransactionForEdit(db, cashback.id);
    expect(fromCashback?.transaction.id).toBe(expense.id);
    expect(fromCashback?.cashback?.amountMinor).toBe(1250);
  });
});

describe('nakit iade — hesap silme', () => {
  it('hesap silinince iade de aynı damgayı alır', async () => {
    const { db, sqlite, account } = await setup();
    const expense = await createTransaction(db, {
      type: 'expense',
      accountId: account.id,
      amountMinor: 40000,
      date: day,
      cashbackMinor: 1250,
    });
    const [cashback] = await cashbackRows(db, expense.id);

    await trashAccount(db, account.id, day);

    expect(rawDeletedAt(sqlite, 'transactions', cashback.id)).toBe(timestamp(day));
    expect(await listTransactions(db)).toHaveLength(0);
  });

  it('hesap geri alınınca iade de geri gelir; kalıcı silinince kalkar', async () => {
    const { db, sqlite, account } = await setup();
    await createTransaction(db, {
      type: 'expense',
      accountId: account.id,
      amountMinor: 40000,
      date: day,
      cashbackMinor: 1250,
    });

    await trashAccount(db, account.id, day);
    await restoreAccount(db, account.id);
    expect(await listTransactions(db)).toHaveLength(2);

    const deletedAt = new Date(2026, 1, 1);
    await trashAccount(db, account.id, deletedAt);
    await purgeAccount(db, account.id);
    expect(rowCount(sqlite, 'transactions')).toBe(0);
  });
});
