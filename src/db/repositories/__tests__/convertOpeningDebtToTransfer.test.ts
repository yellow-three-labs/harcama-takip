import { eq } from 'drizzle-orm';

import { computeBalance } from '../../../domain/balance';
import { accounts } from '../../schema';
import { convertOpeningDebtToTransfer, createAccount } from '../accounts';
import { listTransactions } from '../transactions';
import { createTestDatabase } from '../testing/inMemoryDb';

const openingDate = new Date(2026, 10, 1, 12, 0);
const convertDate = new Date(2026, 10, 28, 12, 0);

async function fixture(openingBalanceMinor: number) {
  const { db } = createTestDatabase();
  const bank = await createAccount(db, {
    name: 'Banka',
    type: 'bank',
    openingBalanceMinor: 1000000,
  });
  const person = await createAccount(db, {
    name: 'Abim',
    type: 'person',
    openingBalanceMinor,
    openingDate,
  });
  return { db, bank, person };
}

describe('convertOpeningDebtToTransfer', () => {
  it('bana borçlu eski borcun tamamını hesaptan kişiye lend transferine çevirir', async () => {
    const { db, bank, person } = await fixture(200000);

    const result = await convertOpeningDebtToTransfer(db, person.id, {
      accountId: bank.id,
      amountMinor: 200000,
      date: convertDate,
      note: 'Eski borç hesaba geçti',
    });
    const entries = await listTransactions(db);

    expect(result.openingBalanceMinor).toBe(0);
    expect(result.openingDate).toBeNull();
    expect(entries).toHaveLength(1);
    expect(entries[0]).toMatchObject({
      type: 'transfer',
      accountId: bank.id,
      toAccountId: person.id,
      amountMinor: 200000,
      debtKind: 'lend',
      note: 'Eski borç hesaba geçti',
    });
    expect(entries[0].date.getTime()).toBe(convertDate.getTime());
    expect(computeBalance(result.openingBalanceMinor, entries, person.id)).toBe(200000);
    expect(computeBalance(bank.openingBalanceMinor, entries, bank.id)).toBe(800000);
  });

  it('ben borçluyum eski borcun tamamını kişiden hesaba borrow transferine çevirir', async () => {
    const { db, bank, person } = await fixture(-500000);

    const result = await convertOpeningDebtToTransfer(db, person.id, {
      accountId: bank.id,
      amountMinor: 500000,
      date: convertDate,
    });
    const entries = await listTransactions(db);

    expect(result.openingBalanceMinor).toBe(0);
    expect(result.openingDate).toBeNull();
    expect(entries).toHaveLength(1);
    expect(entries[0]).toMatchObject({
      type: 'transfer',
      accountId: person.id,
      toAccountId: bank.id,
      amountMinor: 500000,
      debtKind: 'borrow',
    });
    expect(computeBalance(result.openingBalanceMinor, entries, person.id)).toBe(-500000);
    expect(computeBalance(bank.openingBalanceMinor, entries, bank.id)).toBe(1500000);
  });

  it('kısmi dönüşümde eski borç ve tarihi korunur, kalan tutar kadar azalır', async () => {
    const { db, bank, person } = await fixture(200000);

    const result = await convertOpeningDebtToTransfer(db, person.id, {
      accountId: bank.id,
      amountMinor: 50000,
      date: convertDate,
    });
    const entries = await listTransactions(db);

    expect(result.openingBalanceMinor).toBe(150000);
    expect(result.openingDate?.getTime()).toBe(openingDate.getTime());
    expect(entries).toHaveLength(1);
    expect(entries[0]).toMatchObject({ amountMinor: 50000, debtKind: 'lend' });
    expect(computeBalance(result.openingBalanceMinor, entries, person.id)).toBe(200000);
    expect(computeBalance(bank.openingBalanceMinor, entries, bank.id)).toBe(950000);
  });

  it('tutar eski borçtan büyükse reddeder ve hiçbir şey yazmaz', async () => {
    const { db, bank, person } = await fixture(200000);

    await expect(
      convertOpeningDebtToTransfer(db, person.id, {
        accountId: bank.id,
        amountMinor: 200001,
        date: convertDate,
      }),
    ).rejects.toThrow(/Tutar eski borçtan büyük olamaz/);

    expect(await listTransactions(db)).toEqual([]);
    const [unchanged] = await db.select().from(accounts).where(eq(accounts.id, person.id));
    expect(unchanged.openingBalanceMinor).toBe(200000);
    expect(unchanged.openingDate?.getTime()).toBe(openingDate.getTime());
  });

  it('para hesabı yerine kişi hesabı seçilirse reddeder', async () => {
    const { db, person } = await fixture(200000);
    const otherPerson = await createAccount(db, {
      name: 'Ayşe',
      type: 'person',
      openingBalanceMinor: 0,
    });

    await expect(
      convertOpeningDebtToTransfer(db, person.id, {
        accountId: otherPerson.id,
        amountMinor: 10000,
        date: convertDate,
      }),
    ).rejects.toThrow(/para hesabı/i);
    expect(await listTransactions(db)).toEqual([]);
  });

  it('eski borç sıfırken reddeder', async () => {
    const { db, bank, person } = await fixture(0);

    await expect(
      convertOpeningDebtToTransfer(db, person.id, {
        accountId: bank.id,
        amountMinor: 10000,
        date: convertDate,
      }),
    ).rejects.toThrow(/eski borç/i);
    expect(await listTransactions(db)).toEqual([]);
  });

  it('pozitif olmayan tutarı reddeder', async () => {
    const { db, bank, person } = await fixture(200000);

    await expect(
      convertOpeningDebtToTransfer(db, person.id, {
        accountId: bank.id,
        amountMinor: 0,
        date: convertDate,
      }),
    ).rejects.toThrow(/tutar/i);
    expect(await listTransactions(db)).toEqual([]);
  });
});
