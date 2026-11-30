import { and, eq, inArray, isNotNull, isNull, ne, or } from 'drizzle-orm';
import { z } from 'zod';

import {
  debtMoveDirection,
  debtMoveForSide,
  openingBalanceForDebt,
  type DebtSide,
} from '../../domain/debts';
import type { AppDatabase } from '../client';
import {
  accounts,
  installmentItems,
  installmentPlans,
  transactions,
  type Account,
} from '../schema';
import { newId } from '../uuid';
import { purgeTransactionRows, transactionInputSchema } from './transactions';

export const accountInputSchema = z
  .object({
    name: z.string().trim().min(1, 'Hesap adı zorunludur').max(60),
    type: z.enum(['cash', 'bank', 'credit_card', 'person']),
    openingBalanceMinor: z.number().int().default(0),
    openingDate: z.date().nullable().optional(),
    note: z.string().max(240).nullable().optional(),
    statementDay: z.number().int().min(1, 'Kesim günü 1-31 arasında olmalıdır').max(31).nullable().optional(),
    dueDay: z.number().int().min(1, 'Son ödeme günü 1-31 arasında olmalıdır').max(31).nullable().optional(),
    creditLimitMinor: z.number().int().positive('Kredi limiti sıfırdan büyük olmalıdır').nullable().optional(),
  })
  .superRefine((value, context) => {
    if (value.type !== 'credit_card') return;
    if (value.statementDay == null) {
      context.addIssue({ code: 'custom', message: 'Kesim günü zorunludur', path: ['statementDay'] });
    }
    if (value.dueDay == null) {
      context.addIssue({ code: 'custom', message: 'Son ödeme günü zorunludur', path: ['dueDay'] });
    }
    if (value.creditLimitMinor == null) {
      context.addIssue({ code: 'custom', message: 'Kredi limiti zorunludur', path: ['creditLimitMinor'] });
    }
  })
  .transform((value) => ({
    ...value,
    openingDate: value.type === 'person' ? (value.openingDate ?? null) : null,
    note: value.note ?? null,
    statementDay: value.type === 'credit_card' ? (value.statementDay ?? null) : null,
    dueDay: value.type === 'credit_card' ? (value.dueDay ?? null) : null,
    creditLimitMinor: value.type === 'credit_card' ? (value.creditLimitMinor ?? null) : null,
  }));

export type AccountInput = z.input<typeof accountInputSchema>;

/** Kişi hesapları borç ekranı dışındaki hesap seçicilerinde görünmez. */
export function selectableAccountsQuery(db: AppDatabase) {
  return db
    .select()
    .from(accounts)
    .where(and(isNull(accounts.deletedAt), ne(accounts.type, 'person')))
    .orderBy(accounts.createdAt);
}

/** Özet ve Hesaplar ekranındaki aktif para hesapları. */
export function activeMoneyAccountsQuery(db: AppDatabase) {
  return db
    .select()
    .from(accounts)
    .where(
      and(
        isNull(accounts.deletedAt),
        eq(accounts.archived, false),
        ne(accounts.type, 'person'),
      ),
    )
    .orderBy(accounts.createdAt);
}

export function archivedAccountsQuery(db: AppDatabase) {
  return db
    .select()
    .from(accounts)
    .where(
      and(isNull(accounts.deletedAt), eq(accounts.archived, true), ne(accounts.type, 'person')),
    )
    .orderBy(accounts.createdAt);
}

/** Borçlar ekranındaki aktif kişi hesapları. */
export function peopleQuery(db: AppDatabase) {
  return db
    .select()
    .from(accounts)
    .where(
      and(isNull(accounts.deletedAt), eq(accounts.archived, false), eq(accounts.type, 'person')),
    )
    .orderBy(accounts.createdAt);
}

export function archivedPeopleQuery(db: AppDatabase) {
  return db
    .select()
    .from(accounts)
    .where(
      and(isNull(accounts.deletedAt), eq(accounts.archived, true), eq(accounts.type, 'person')),
    )
    .orderBy(accounts.createdAt);
}

/** Kişi arşivden çıkarıldığında Borçlar ekranına yeniden döner. */
export function isPersonAccount(account: Pick<Account, 'type'>): boolean {
  return account.type === 'person';
}

export async function createAccount(db: AppDatabase, input: AccountInput): Promise<Account> {
  const values = accountInputSchema.parse(input);
  const [account] = await db
    .insert(accounts)
    .values({ id: newId(), ...values })
    .returning();
  return account;
}

/** Kişi ekleme formundaki "Eski borç" / "Şimdi verdim/aldım" kayıt şekli. */
export type PersonDebtMode = 'opening' | 'now';

export interface CreatePersonWithDebtInput {
  name: string;
  note?: string | null;
  side: DebtSide;
  /** Eski borçta açılış bakiyesi, "şimdi" seçeneğinde transfer tutarı. */
  amountMinor: number;
  date?: Date;
  mode: PersonDebtMode;
  /** "Şimdi" seçeneğinde paranın çıkacağı/gireceği hesap. */
  accountId?: string | null;
}

/**
 * Kişiyi ve gerekiyorsa "şimdi verdim/aldım" transferini tek SQLite
 * transaction'ında oluşturur. Transfer yazılamazsa kişi de geri alınır.
 */
export async function createPersonWithDebt(
  db: AppDatabase,
  input: CreatePersonWithDebtInput,
): Promise<Account> {
  if (!Number.isSafeInteger(input.amountMinor) || input.amountMinor < 0) {
    throw new TypeError('Borç tutarı negatif olmayan bir tamsayı kuruş olmalıdır');
  }

  const amountMinor = input.amountMinor;
  const date = input.date ?? new Date();
  const useTransfer = input.mode === 'now' && amountMinor > 0;
  const moneyAccountId = input.accountId ?? null;
  const transferKind = debtMoveForSide(input.side);
  const toPerson = debtMoveDirection[transferKind] === 'to_person';

  if (useTransfer && moneyAccountId === null) {
    throw new Error('Şimdi eklenen borç için para hesabı seçilmelidir');
  }

  const personValues = accountInputSchema.parse({
    name: input.name,
    type: 'person',
    openingBalanceMinor: useTransfer ? 0 : openingBalanceForDebt(input.side, amountMinor),
    openingDate: useTransfer || amountMinor === 0 ? null : date,
    note: input.note ?? null,
  });
  const personId = newId();

  const transferValues =
    useTransfer && moneyAccountId !== null
      ? transactionInputSchema.parse({
          type: 'transfer',
          accountId: toPerson ? moneyAccountId : personId,
          toAccountId: toPerson ? personId : moneyAccountId,
          amountMinor,
          date,
          note: input.note?.trim() || null,
          debtKind: transferKind,
        })
      : null;

  await db.$client.withTransactionAsync(async () => {
    await db.insert(accounts).values({ id: personId, ...personValues });
    if (transferValues) {
      await db.insert(transactions).values({
        id: newId(),
        type: transferValues.type,
        accountId: transferValues.accountId,
        toAccountId: transferValues.toAccountId ?? null,
        amountMinor: transferValues.amountMinor,
        date: transferValues.date ?? date,
        note: transferValues.note ?? null,
        debtKind: transferValues.debtKind ?? null,
      });
    }
  });

  const [created] = await db.select().from(accounts).where(eq(accounts.id, personId));
  if (!created) throw new Error('Kişi oluşturulamadı');
  return created;
}

export interface ConvertOpeningDebtToTransferInput {
  /** Paranın çıktığı/girdiği aktif para hesabı. */
  accountId: string;
  /** Eski borçtan hesaba yansıtılacak tutar (pozitif kuruş). */
  amountMinor: number;
  date?: Date;
  note?: string | null;
}

/**
 * Kişinin eski borcunun bir kısmını (veya tamamını) hesabına yansıtır: eski
 * borç tutar kadar azaltılır ve aynı yönde bir borç transferi yazılır. Kişinin
 * toplam bakiyesi değişmez; yalnızca para hesabının bakiyesi etkilenir.
 * Doğrulama hatasında hiçbir kayıt yazılmaz.
 */
export async function convertOpeningDebtToTransfer(
  db: AppDatabase,
  personId: string,
  input: ConvertOpeningDebtToTransferInput,
): Promise<Account> {
  if (!Number.isSafeInteger(input.amountMinor) || input.amountMinor <= 0) {
    throw new Error('Tutar pozitif bir tamsayı kuruş olmalıdır');
  }

  const [person] = await db
    .select()
    .from(accounts)
    .where(
      and(
        eq(accounts.id, personId),
        eq(accounts.type, 'person'),
        isNull(accounts.deletedAt),
      ),
    );
  if (!person) throw new Error('Kişi bulunamadı');

  const openingBalanceMinor = person.openingBalanceMinor;
  if (openingBalanceMinor === 0) {
    throw new Error('Dönüştürülecek eski borç yok');
  }
  if (input.amountMinor > Math.abs(openingBalanceMinor)) {
    throw new Error('Tutar eski borçtan büyük olamaz');
  }

  const [moneyAccount] = await db
    .select({ id: accounts.id })
    .from(accounts)
    .where(
      and(
        eq(accounts.id, input.accountId),
        isNull(accounts.deletedAt),
        eq(accounts.archived, false),
        ne(accounts.type, 'person'),
      ),
    );
  if (!moneyAccount) throw new Error('Seçilen hesap aktif bir para hesabı değil');

  const date = input.date ?? new Date();
  const side: DebtSide = openingBalanceMinor > 0 ? 'owed_to_me' : 'i_owe';
  const transferKind = debtMoveForSide(side);
  const toPerson = debtMoveDirection[transferKind] === 'to_person';
  const note = input.note?.trim() ? input.note.trim() : null;
  const remainingOpening =
    openingBalanceMinor > 0
      ? openingBalanceMinor - input.amountMinor
      : openingBalanceMinor + input.amountMinor;

  const transferValues = transactionInputSchema.parse({
    type: 'transfer',
    accountId: toPerson ? moneyAccount.id : personId,
    toAccountId: toPerson ? personId : moneyAccount.id,
    amountMinor: input.amountMinor,
    date,
    note,
    debtKind: transferKind,
  });

  await db.$client.withTransactionAsync(async () => {
    await db
      .update(accounts)
      .set({
        openingBalanceMinor: remainingOpening,
        openingDate: remainingOpening === 0 ? null : person.openingDate,
        updatedAt: new Date(),
      })
      .where(and(eq(accounts.id, personId), isNull(accounts.deletedAt)));
    await db.insert(transactions).values({
      id: newId(),
      type: transferValues.type,
      accountId: transferValues.accountId,
      toAccountId: transferValues.toAccountId ?? null,
      amountMinor: transferValues.amountMinor,
      date: transferValues.date ?? date,
      note: transferValues.note ?? null,
      debtKind: transferValues.debtKind ?? null,
    });
  });

  const [updated] = await db.select().from(accounts).where(eq(accounts.id, personId));
  if (!updated) throw new Error('Kişi güncellenemedi');
  return updated;
}

export async function updateAccount(
  db: AppDatabase,
  id: string,
  input: AccountInput,
): Promise<Account> {
  const values = accountInputSchema.parse(input);
  const [current] = await db.select().from(accounts).where(eq(accounts.id, id));
  if (!current) throw new Error('Hesap bulunamadı');
  if (current.deletedAt) throw new Error('Silinmiş hesap güncellenemez');
  if (current.type !== values.type) throw new Error('Hesap türü değiştirilemez');

  const [updated] = await db
    .update(accounts)
    .set({
      name: values.name,
      openingBalanceMinor: values.openingBalanceMinor,
      openingDate: values.openingDate,
      note: values.note,
      statementDay: values.statementDay,
      dueDay: values.dueDay,
      creditLimitMinor: values.creditLimitMinor,
      updatedAt: new Date(),
    })
    .where(and(eq(accounts.id, id), isNull(accounts.deletedAt)))
    .returning();
  if (!updated) throw new Error('Hesap güncellenemedi');
  return updated;
}

export async function softDeleteAccount(db: AppDatabase, id: string): Promise<void> {
  await db
    .update(accounts)
    .set({ deletedAt: new Date() })
    .where(and(eq(accounts.id, id), isNull(accounts.deletedAt)));
}

export async function listAccounts(db: AppDatabase): Promise<Account[]> {
  return db
    .select()
    .from(accounts)
    .where(isNull(accounts.deletedAt))
    .orderBy(accounts.createdAt);
}

/** İşlem geçmişi olan hesap silinmez; arşivlenir ve listelerde gizlenir. */
export async function archiveAccount(db: AppDatabase, id: string): Promise<void> {
  await db
    .update(accounts)
    .set({ archived: true, updatedAt: new Date() })
    .where(and(eq(accounts.id, id), isNull(accounts.deletedAt)));
}

/** Arşivden çıkarılan hesap tekrar aktif listeye döner. */
export async function unarchiveAccount(db: AppDatabase, id: string): Promise<void> {
  await db
    .update(accounts)
    .set({ archived: false, updatedAt: new Date() })
    .where(and(eq(accounts.id, id), isNull(accounts.deletedAt)));
}

/**
 * Hesabı ve kaynak/hedef olarak bağlı tüm işlemleri aynı zaman damgasıyla
 * Silinenler'e taşır. Split ve taksit kayıtlarına dokunulmaz; işlem silindiği
 * için zaten hesaplara girmezler.
 */
export async function trashAccount(
  db: AppDatabase,
  id: string,
  now: Date = new Date(),
): Promise<void> {
  await db.$client.withTransactionAsync(async () => {
    const [account] = await db
      .select({ id: accounts.id })
      .from(accounts)
      .where(and(eq(accounts.id, id), isNull(accounts.deletedAt)));
    if (!account) throw new Error('Hesap bulunamadı veya zaten Silinenlerʼde');

    await db
      .update(accounts)
      .set({ deletedAt: now, updatedAt: now })
      .where(eq(accounts.id, id));
    await db
      .update(transactions)
      .set({ deletedAt: now, updatedAt: now })
      .where(
        and(
          isNull(transactions.deletedAt),
          or(eq(transactions.accountId, id), eq(transactions.toAccountId, id)),
        ),
      );
  });
}

/** Yalnız hesapla aynı damgada silinen işlemler geri gelir; tekil silmeler korunur. */
export async function restoreAccount(db: AppDatabase, id: string): Promise<void> {
  await db.$client.withTransactionAsync(async () => {
    const [account] = await db.select().from(accounts).where(eq(accounts.id, id));
    if (!account) throw new Error('Hesap bulunamadı');
    if (!account.deletedAt) throw new Error('Hesap silinmiş değil');

    const now = new Date();
    await db
      .update(accounts)
      .set({ deletedAt: null, updatedAt: now })
      .where(eq(accounts.id, id));
    await db
      .update(transactions)
      .set({ deletedAt: null, updatedAt: now })
      .where(
        and(
          eq(transactions.deletedAt, new Date(account.deletedAt)),
          or(eq(transactions.accountId, id), eq(transactions.toAccountId, id)),
        ),
      );
  });
}

/** Dahili: çağıran SQLite transaction'ı açar; purgeAll aynı transaction'ı kullanır. */
async function purgeAccountRows(db: AppDatabase, id: string): Promise<void> {
  const related = await db
    .select({ id: transactions.id })
    .from(transactions)
    .where(or(eq(transactions.accountId, id), eq(transactions.toAccountId, id)));
  await purgeTransactionRows(
    db,
    related.map((row) => row.id),
  );

  // updateTransaction'dan kalan, işleme bağlı olmayan planlar da hesaba aittir.
  const planIds = (
    await db.select({ id: installmentPlans.id }).from(installmentPlans).where(eq(installmentPlans.accountId, id))
  ).map((row) => row.id);
  if (planIds.length > 0) {
    await db.delete(installmentItems).where(inArray(installmentItems.planId, planIds));
    await db.delete(installmentPlans).where(inArray(installmentPlans.id, planIds));
  }
  await db.delete(accounts).where(eq(accounts.id, id));
}

/** Zaten yumuşak silinmiş hesabı ve bağlı kayıtlarını fiziksel olarak siler. */
export async function purgeAccount(db: AppDatabase, id: string): Promise<void> {
  await db.$client.withTransactionAsync(async () => {
    const [account] = await db.select().from(accounts).where(eq(accounts.id, id));
    if (!account) throw new Error('Hesap bulunamadı');
    if (!account.deletedAt) throw new Error('Yalnız silinmiş hesap kalıcı olarak silinebilir');
    await purgeAccountRows(db, id);
  });
}

/** Silinenler'deki hesap ve işlemlerin tamamını tek transaction'da temizler. */
export async function purgeAll(db: AppDatabase): Promise<void> {
  await db.$client.withTransactionAsync(async () => {
    const deletedAccounts = (
      await db.select({ id: accounts.id }).from(accounts).where(isNotNull(accounts.deletedAt))
    ).map((row) => row.id);
    const deletedTransactions = (
      await db.select({ id: transactions.id }).from(transactions).where(isNotNull(transactions.deletedAt))
    ).map((row) => row.id);

    for (const id of deletedAccounts) {
      await purgeAccountRows(db, id);
    }
    if (deletedTransactions.length > 0) {
      const remaining = await db
        .select({ id: transactions.id })
        .from(transactions)
        .where(inArray(transactions.id, deletedTransactions));
      await purgeTransactionRows(
        db,
        remaining.map((row) => row.id),
      );
    }
  });
}
