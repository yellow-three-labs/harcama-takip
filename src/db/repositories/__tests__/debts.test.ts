import {
  accountInputSchema,
  createAccount,
  peopleQuery,
  selectableAccountsQuery,
} from '../accounts';
import { createTransaction, listTransactions } from '../transactions';
import { createTestDatabase } from '../testing/inMemoryDb';
import { computeBalance } from '../../../domain/balance';
import { summarizeDebts } from '../../../domain/debts';
import { monthlyTotals } from '../../../domain/reports';

const january = new Date(2026, 0, 10);

async function fixture() {
  const { db, sqlite } = createTestDatabase();
  const bank = await createAccount(db, {
    name: 'Banka',
    type: 'bank',
    openingBalanceMinor: 1000000,
  });
  return { db, sqlite, bank };
}

async function person(db: Awaited<ReturnType<typeof fixture>>['db'], name: string, opening = 0) {
  return createAccount(db, { name, type: 'person', openingBalanceMinor: opening, note: 'Not' });
}

describe('kişi hesabı ile borç hareketleri', () => {
  it('borç verince kişi alacaklı, banka borçlu olur; ayın gideri değişmez', async () => {
    const { db, bank } = await fixture();
    const ahmet = await person(db, 'Ahmet');
    const before = monthlyTotals(await listTransactions(db), '2026-01');

    const movement = await createTransaction(db, {
      type: 'transfer',
      accountId: bank.id,
      toAccountId: ahmet.id,
      amountMinor: 100000,
      debtKind: 'lend',
      date: january,
    });
    const entries = await listTransactions(db);

    expect(movement).toMatchObject({ debtKind: 'lend' });
    expect(computeBalance(ahmet.openingBalanceMinor, entries, ahmet.id)).toBe(100000);
    expect(computeBalance(bank.openingBalanceMinor, entries, bank.id)).toBe(900000);
    expect(monthlyTotals(entries, '2026-01')).toEqual(before);
    expect(monthlyTotals(entries, '2026-01')).toEqual({ incomeMinor: 0, expenseMinor: 0 });
  });

  it('ödeme alınınca alacak azalır', async () => {
    const { db, bank } = await fixture();
    const ahmet = await person(db, 'Ahmet');
    await createTransaction(db, {
      type: 'transfer',
      accountId: bank.id,
      toAccountId: ahmet.id,
      amountMinor: 100000,
      debtKind: 'lend',
      date: january,
    });
    await createTransaction(db, {
      type: 'transfer',
      accountId: ahmet.id,
      toAccountId: bank.id,
      amountMinor: 40000,
      debtKind: 'payment_received',
      date: new Date(2026, 0, 12),
    });

    const summary = summarizeDebts(
      [{ id: ahmet.id, name: ahmet.name, openingBalanceMinor: ahmet.openingBalanceMinor }],
      await listTransactions(db),
    );
    expect(summary.receivables[0].balanceMinor).toBe(60000);
    expect(summary.receivableMinor).toBe(60000);
  });

  it('borç alıp ödeyince kişi Kapananlarʼa düşer', async () => {
    const { db } = await fixture();
    const ayse = await person(db, 'Ayşe');
    const bank = (await selectableAccountsQuery(db))[0];
    const borrow = await createTransaction(db, {
      type: 'transfer',
      accountId: ayse.id,
      toAccountId: bank.id,
      amountMinor: 50000,
      debtKind: 'borrow',
      date: january,
    });
    const payment = await createTransaction(db, {
      type: 'transfer',
      accountId: bank.id,
      toAccountId: ayse.id,
      amountMinor: 50000,
      debtKind: 'payment_made',
      date: new Date(2026, 0, 12),
    });

    const entries = await listTransactions(db);
    expect(borrow.debtKind).toBe('borrow');
    expect(payment.debtKind).toBe('payment_made');
    expect(computeBalance(ayse.openingBalanceMinor, entries, ayse.id)).toBe(0);
    const summary = summarizeDebts(
      [{ id: ayse.id, name: ayse.name, openingBalanceMinor: ayse.openingBalanceMinor }],
      entries,
    );
    expect(summary.closed.map((row) => row.name)).toEqual(['Ayşe']);
  });

  it('mevcut durum "Ben borçluyum" negatif açılış bakiyesi yazar', async () => {
    const { db } = await fixture();
    const values = accountInputSchema.parse({
      name: 'Ayşe',
      type: 'person',
      openingBalanceMinor: -30000,
    });
    const ayse = await createAccount(db, values);

    expect(ayse.openingBalanceMinor).toBe(-30000);
    expect(ayse.statementDay).toBeNull();
    expect(ayse.creditLimitMinor).toBeNull();
    expect(peopleQuery(db)).resolves.toEqual([ayse]);
  });

  it('kişi hesapları normal hesap seçicisinde yer almaz', async () => {
    const { db, bank } = await fixture();
    const ayse = await person(db, 'Ayşe');

    const selectable = await selectableAccountsQuery(db);
    const people = await peopleQuery(db);

    expect(selectable.map((account) => account.id)).toEqual([bank.id]);
    expect(people.map((account) => account.id)).toEqual([ayse.id]);
  });

  it('kişi hesabında kart alanları kabul edilmez', async () => {
    expect(
      accountInputSchema.parse({
        name: 'Ahmet',
        type: 'person',
        openingBalanceMinor: 10000,
        statementDay: 15,
        dueDay: 25,
        creditLimitMinor: 500000,
      }),
    ).toMatchObject({ statementDay: null, dueDay: null, creditLimitMinor: null });
  });
});
