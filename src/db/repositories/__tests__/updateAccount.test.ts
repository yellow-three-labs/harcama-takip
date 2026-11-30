import { computeBalance } from '../../../domain/balance';
import { createAccount, trashAccount, updateAccount } from '../accounts';
import { createTransaction, listTransactions } from '../transactions';
import { createTestDatabase } from '../testing/inMemoryDb';

describe('updateAccount', () => {
  it('ad ve açılış bakiyesi güncellenir; bakiye yeni açılışla yeniden hesaplanır', async () => {
    const { db } = createTestDatabase();
    const account = await createAccount(db, { name: 'Eski', type: 'bank', openingBalanceMinor: 10000 });
    await createTransaction(db, {
      type: 'expense',
      accountId: account.id,
      amountMinor: 2000,
      date: new Date(2026, 0, 5),
    });

    const updated = await updateAccount(db, account.id, {
      name: 'Yeni',
      type: 'bank',
      openingBalanceMinor: 5000,
    });

    expect(updated.name).toBe('Yeni');
    expect(updated.openingBalanceMinor).toBe(5000);
    const entries = await listTransactions(db);
    expect(computeBalance(updated.openingBalanceMinor, entries, account.id)).toBe(3000);
  });

  it('kişinin eski borç tarihini günceller', async () => {
    const { db } = createTestDatabase();
    const person = await createAccount(db, {
      name: 'Abim',
      type: 'person',
      openingBalanceMinor: 200000,
      openingDate: new Date(2026, 10, 20),
    });
    const newDate = new Date(2026, 10, 28);

    const updated = await updateAccount(db, person.id, {
      name: 'Abim',
      type: 'person',
      openingBalanceMinor: 150000,
      openingDate: newDate,
    });

    expect(updated.openingBalanceMinor).toBe(150000);
    expect(updated.openingDate?.getTime()).toBe(newDate.getTime());
  });

  it('kart alanları değişir', async () => {
    const { db } = createTestDatabase();
    const card = await createAccount(db, {
      name: 'Kart',
      type: 'credit_card',
      statementDay: 1,
      dueDay: 10,
      creditLimitMinor: 100000,
    });

    const updated = await updateAccount(db, card.id, {
      name: 'Kart 2',
      type: 'credit_card',
      statementDay: 15,
      dueDay: 25,
      creditLimitMinor: 200000,
    });

    expect(updated.statementDay).toBe(15);
    expect(updated.dueDay).toBe(25);
    expect(updated.creditLimitMinor).toBe(200000);
  });

  it('tür değişikliği reddedilir', async () => {
    const { db } = createTestDatabase();
    const account = await createAccount(db, { name: 'Nakit', type: 'cash', openingBalanceMinor: 0 });
    await expect(
      updateAccount(db, account.id, { name: 'Nakit', type: 'bank', openingBalanceMinor: 0 }),
    ).rejects.toThrow(/Hesap türü değiştirilemez/);
  });

  it('boş ad reddedilir', async () => {
    const { db } = createTestDatabase();
    const account = await createAccount(db, { name: 'Nakit', type: 'cash', openingBalanceMinor: 0 });
    await expect(
      updateAccount(db, account.id, { name: '  ', type: 'cash', openingBalanceMinor: 0 }),
    ).rejects.toThrow();
  });

  it('silinmiş hesap güncellenemez', async () => {
    const { db } = createTestDatabase();
    const account = await createAccount(db, { name: 'Nakit', type: 'cash', openingBalanceMinor: 0 });
    await trashAccount(db, account.id, new Date(2026, 0, 1));
    await expect(
      updateAccount(db, account.id, { name: 'Yeni', type: 'cash', openingBalanceMinor: 0 }),
    ).rejects.toThrow();
  });
});
