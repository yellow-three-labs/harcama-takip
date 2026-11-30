import { computeBalance } from '../../../domain/balance';
import { createAccount, createPersonWithDebt } from '../accounts';
import { listTransactions } from '../transactions';
import { createTestDatabase } from '../testing/inMemoryDb';

const debtDate = new Date(2026, 10, 28, 12, 0);

async function fixture() {
  const { db } = createTestDatabase();
  const bank = await createAccount(db, {
    name: 'Banka',
    type: 'bank',
    openingBalanceMinor: 1000000,
  });
  return { db, bank };
}

describe('createPersonWithDebt', () => {
  it('eski borçta açılış bakiyesi ve tarihi yazar, transfer oluşturmaz', async () => {
    const { db } = await fixture();

    const person = await createPersonWithDebt(db, {
      name: 'Abim',
      side: 'owed_to_me',
      amountMinor: 200000,
      date: debtDate,
      mode: 'opening',
      note: 'Eski borç',
    });

    expect(person.type).toBe('person');
    expect(person.openingBalanceMinor).toBe(200000);
    expect(person.openingDate?.getTime()).toBe(debtDate.getTime());
    expect(person.note).toBe('Eski borç');
    expect(await listTransactions(db)).toEqual([]);
  });

  it('eski borç "Ben borçluyum" yönünde negatif açılış yazar', async () => {
    const { db } = await fixture();

    const person = await createPersonWithDebt(db, {
      name: 'Ayşe',
      side: 'i_owe',
      amountMinor: 50000,
      date: debtDate,
      mode: 'opening',
    });

    expect(person.openingBalanceMinor).toBe(-50000);
    expect(person.openingDate?.getTime()).toBe(debtDate.getTime());
  });

  it('"şimdi verdim" kişiye lend transferi yazar, hesap bakiyesi düşer', async () => {
    const { db, bank } = await fixture();

    const person = await createPersonWithDebt(db, {
      name: 'Ahmet',
      side: 'owed_to_me',
      amountMinor: 200000,
      date: debtDate,
      mode: 'now',
      accountId: bank.id,
    });
    const entries = await listTransactions(db);

    expect(person.openingBalanceMinor).toBe(0);
    expect(person.openingDate).toBeNull();
    expect(entries).toHaveLength(1);
    expect(entries[0]).toMatchObject({
      type: 'transfer',
      accountId: bank.id,
      toAccountId: person.id,
      amountMinor: 200000,
      debtKind: 'lend',
    });
    expect(entries[0].date.getTime()).toBe(debtDate.getTime());
    expect(computeBalance(person.openingBalanceMinor, entries, person.id)).toBe(200000);
    expect(computeBalance(bank.openingBalanceMinor, entries, bank.id)).toBe(800000);
  });

  it('"şimdi aldım" kişiden borrow transferi yazar, hesap bakiyesi artar', async () => {
    const { db, bank } = await fixture();

    const person = await createPersonWithDebt(db, {
      name: 'Mehmet',
      side: 'i_owe',
      amountMinor: 50000,
      date: debtDate,
      mode: 'now',
      accountId: bank.id,
    });
    const entries = await listTransactions(db);

    expect(person.openingBalanceMinor).toBe(0);
    expect(entries).toHaveLength(1);
    expect(entries[0]).toMatchObject({
      type: 'transfer',
      accountId: person.id,
      toAccountId: bank.id,
      amountMinor: 50000,
      debtKind: 'borrow',
    });
    expect(computeBalance(person.openingBalanceMinor, entries, person.id)).toBe(-50000);
    expect(computeBalance(bank.openingBalanceMinor, entries, bank.id)).toBe(1050000);
  });

  it('tutar sıfırsa transfer yazmaz ve tarih bırakmaz', async () => {
    const { db } = await fixture();

    const person = await createPersonWithDebt(db, {
      name: 'Bakiyesiz',
      side: 'owed_to_me',
      amountMinor: 0,
      date: debtDate,
      mode: 'now',
      accountId: null,
    });

    expect(person.openingBalanceMinor).toBe(0);
    expect(person.openingDate).toBeNull();
    expect(await listTransactions(db)).toEqual([]);
  });

  it('"şimdi" için hesap seçilmeden kaydetmez', async () => {
    const { db } = await fixture();

    await expect(
      createPersonWithDebt(db, {
        name: 'Ahmet',
        side: 'owed_to_me',
        amountMinor: 10000,
        date: debtDate,
        mode: 'now',
      }),
    ).rejects.toThrow(/para hesabı/);
  });
});
