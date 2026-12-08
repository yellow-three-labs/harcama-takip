import { and, eq, inArray, isNull, lt } from 'drizzle-orm';
import { z } from 'zod';

import {
  buildInstallmentSchedule,
  cancelInstallmentPlan as buildInstallmentReversals,
  paidInstallmentCount,
  type InstallmentItem,
} from '../../domain/installments';
import { validateSplits } from '../../domain/splits';
import type { AppDatabase } from '../client';
import {
  accounts,
  categories,
  installmentItems,
  installmentPlans,
  transactionSplits,
  transactions,
  type Transaction,
} from '../schema';
import { newId } from '../uuid';

export const CASHBACK_CATEGORY_NAME = 'Nakit iade';
const CASHBACK_CATEGORY_ICON = '💸';

const splitSchema = z.object({
  categoryId: z.string().nullable().optional(),
  amountMinor: z.number().int().positive(),
  note: z.string().nullable().optional(),
});

const installmentSchema = z.object({
  count: z.number().int().min(1).max(60),
  interestMinor: z.number().int().nonnegative().default(0),
});

/**
 * Güncellemede üç ayrı niyet vardır: nesne = koru/yeniden kur, null = bilinçli
 * kapat, undefined (alan hiç gönderilmedi) = mevcut plana dokunma.
 */
const installmentUpdateSchema = installmentSchema
  .nullable()
  .optional()
  .describe('null: kapat; undefined: dokunma; nesne: koru veya yeniden kur');

export const transactionInputSchema = z
  .object({
    type: z.enum(['income', 'expense', 'transfer']),
    accountId: z.string().min(1),
    toAccountId: z.string().min(1).nullable().optional(),
    amountMinor: z.number().int().positive(),
    categoryId: z.string().nullable().optional(),
    date: z.coerce.date().optional(),
    note: z.string().nullable().optional(),
    debtKind: z
      .enum(['lend', 'borrow', 'payment_received', 'payment_made'])
      .nullable()
      .optional(),
    splits: z.array(splitSchema).nullable().optional(),
    installment: installmentUpdateSchema,
    /**
     * İsteğe bağlı nakit iade (cashback) tutarı. Giderde ayrı bir gelir işlemi
     * oluşturur. Güncellemede undefined = dokunma, null = iadeyi kaldır.
     */
    cashbackMinor: z.number().int().positive().nullable().optional(),
    /** İşlemi oluşturan tekrarlayan kural (şablondan doldurulan işlemde boş). */
    recurringRuleId: z.string().min(1).nullable().optional(),
  })
  .superRefine((value, context) => {
    if (value.type === 'transfer') {
      if (!value.toAccountId) {
        context.addIssue({ code: 'custom', message: 'Transfer için hedef hesap zorunludur' });
      } else if (value.toAccountId === value.accountId) {
        context.addIssue({ code: 'custom', message: 'Transfer kaynak ve hedef hesap aynı olamaz' });
      }
    }
    if (value.splits?.length) {
      const sum = value.splits.reduce((total, split) => total + split.amountMinor, 0);
      if (sum !== value.amountMinor) {
        context.addIssue({ code: 'custom', message: 'Alt kalemlerin toplamı ana tutara eşit olmalıdır' });
      }
    }
    if (value.installment && value.type !== 'expense') {
      context.addIssue({ code: 'custom', message: 'Taksitli işlem yalnızca gider olabilir' });
    }
    if (value.cashbackMinor != null) {
      if (value.type !== 'expense') {
        context.addIssue({ code: 'custom', message: 'Nakit iade yalnızca gider işleminde kullanılabilir' });
      } else if (value.cashbackMinor > value.amountMinor) {
        context.addIssue({ code: 'custom', message: 'Nakit iade tutarı giderden büyük olamaz' });
      }
    }
  });

export type TransactionInput = z.input<typeof transactionInputSchema>;

/** Ham SQL ile, tüm alt kalemler eklendikten sonra kesin toplam eşitliğini doğrular. */
function assertSplitTotal(sqlite: AppDatabase['$client'], transactionId: string): void {
  const row = sqlite.getFirstSync<{ difference: number }>(
    `SELECT COALESCE((
      SELECT SUM(amount_minor) FROM transaction_splits
      WHERE transaction_id = ? AND deleted_at IS NULL
    ), 0) - (
      SELECT amount_minor FROM transactions WHERE id = ? AND deleted_at IS NULL
    ) AS difference`,
    transactionId,
    transactionId,
  );
  if (!row || row.difference !== 0) {
    throw new Error('Alt kalemlerin toplamı ana tutara eşit olmalıdır');
  }
}

/** Kesim gününün tek doğruluk kaynağı hesaptır; girdiden alınmaz. */
async function getInstallmentStatementDay(db: AppDatabase, accountId: string): Promise<number> {
  const [account] = await db
    .select({ name: accounts.name, type: accounts.type, statementDay: accounts.statementDay })
    .from(accounts)
    .where(and(eq(accounts.id, accountId), isNull(accounts.deletedAt)));

  if (!account) {
    throw new Error(`Taksitli işlem için hesap bulunamadı: ${accountId}`);
  }
  if (account.type !== 'credit_card') {
    throw new Error(`Taksitli işlem yalnızca kredi kartı hesabında oluşturulabilir: ${account.name}`);
  }
  if (account.statementDay == null) {
    throw new Error(`Taksitli işlem için "${account.name}" hesabının kesim günü tanımlı olmalıdır`);
  }
  return account.statementDay;
}

/** Nakit iade kategorisini bulur; yoksa bir kez oluşturur (mevcut kurulumlar dahil). */
async function ensureCashbackCategory(db: AppDatabase): Promise<string> {
  const [existing] = await db
    .select({ id: categories.id })
    .from(categories)
    .where(
      and(
        eq(categories.name, CASHBACK_CATEGORY_NAME),
        eq(categories.kind, 'income'),
        isNull(categories.deletedAt),
      ),
    );
  if (existing) return existing.id;

  const id = newId();
  await db.insert(categories).values({
    id,
    name: CASHBACK_CATEGORY_NAME,
    kind: 'income',
    icon: CASHBACK_CATEGORY_ICON,
  });
  return id;
}

type CashbackParent = { id: string; accountId: string; date: Date };

/**
 * Gider işlemine bağlı nakit iade gelirini senkronlar. `undefined` dokunmama,
 * `null` kaldırma, pozitif sayı ise ekleme/güncelleme anlamına gelir. Tarih ve
 * hesap ana işlemle birlikte taşınır.
 */
async function syncCashback(
  db: AppDatabase,
  parent: CashbackParent,
  intent: number | null | undefined,
  now: Date,
  categoryId: string | null,
): Promise<void> {
  if (intent === undefined) return;

  const [existing] = await db
    .select()
    .from(transactions)
    .where(
      and(eq(transactions.parentTransactionId, parent.id), isNull(transactions.deletedAt)),
    );

  if (intent != null && intent > 0) {
    if (existing) {
      await db
        .update(transactions)
        .set({
          accountId: parent.accountId,
          date: parent.date,
          amountMinor: intent,
          categoryId: categoryId ?? existing.categoryId,
          updatedAt: now,
        })
        .where(eq(transactions.id, existing.id));
      return;
    }

    await db.insert(transactions).values({
      id: newId(),
      type: 'income',
      accountId: parent.accountId,
      toAccountId: null,
      amountMinor: intent,
      categoryId,
      date: parent.date,
      note: null,
      parentTransactionId: parent.id,
    });
    return;
  }

  if (existing) {
    await db
      .update(transactions)
      .set({ deletedAt: now, updatedAt: now })
      .where(eq(transactions.id, existing.id));
  }
}

/**
 * İşlemi (split/taksit/nakit iade dahil) zaten açık bir transaction içinde yazar.
 * Kendi transaction'ını AÇMAZ; çağıran yönetir. @internal
 */
export async function insertTransactionInTx(
  db: AppDatabase,
  input: TransactionInput,
  options?: { id?: string },
): Promise<string> {
  const values = transactionInputSchema.parse(input);
  const id = options?.id ?? newId();
  const date = values.date ?? new Date();
  const schedule: InstallmentItem[] | null = values.installment
    ? buildInstallmentSchedule({
        totalMinor: values.amountMinor,
        count: values.installment.count,
        interestMinor: values.installment.interestMinor,
        statementDay: await getInstallmentStatementDay(db, values.accountId),
        purchaseDate: date,
      })
    : null;

  await db.insert(transactions).values({
    id,
    type: values.type,
    accountId: values.accountId,
    toAccountId: values.toAccountId ?? null,
    amountMinor: values.amountMinor,
    categoryId: values.categoryId ?? null,
    date,
    note: values.note ?? null,
    debtKind: values.debtKind ?? null,
    recurringRuleId: values.recurringRuleId ?? null,
  });

  if (values.splits?.length) {
    validateSplits(
      values.amountMinor,
      values.splits.map((split) => ({ amountMinor: split.amountMinor })),
    );
    await db.insert(transactionSplits).values(
      values.splits.map((split) => ({
        id: newId(),
        transactionId: id,
        categoryId: split.categoryId ?? null,
        amountMinor: split.amountMinor,
        note: split.note ?? null,
      })),
    );
    assertSplitTotal(db.$client, id);
  }

  if (values.installment && schedule) {
    const planId = newId();
    await db.insert(installmentPlans).values({
      id: planId,
      accountId: values.accountId,
      totalMinor: values.amountMinor,
      count: values.installment.count,
      interestMinor: values.installment.interestMinor,
      firstStatementDate: schedule[0].statementDate,
    });
    await db.insert(installmentItems).values(
      schedule.map((item) => ({
        id: newId(),
        planId,
        seq: item.seq,
        amountMinor: item.amountMinor,
        interestMinor: item.interestMinor,
        statementDate: item.statementDate,
      })),
    );
    await db
      .update(transactions)
      .set({ installmentPlanId: planId })
      .where(eq(transactions.id, id));
  }

  if (values.type === 'expense' && values.cashbackMinor != null) {
    await syncCashback(
      db,
      { id, accountId: values.accountId, date },
      values.cashbackMinor,
      date,
      await ensureCashbackCategory(db),
    );
  }

  return id;
}

/**
 * Taksitli/split'li işlem tek SQLite transaction'ında yazılır; biri başarısız olursa hiçbiri kalmaz.
 */
export async function createTransaction(
  db: AppDatabase,
  input: TransactionInput,
): Promise<Transaction> {
  let createdId = '';
  await db.$client.withTransactionAsync(async () => {
    createdId = await insertTransactionInTx(db, input);
  });

  const [created] = await db.select().from(transactions).where(eq(transactions.id, createdId));
  return created;
}

/**
 * Mevcut işlemi tek SQLite transaction'ında günceller. Alt kalemler ve taksit
 * planı tombstone ile değiştirilir; geçmiş kayıtlar fiziksel olarak silinmez.
 */
export async function updateTransaction(
  db: AppDatabase,
  id: string,
  input: TransactionInput,
  now: Date = new Date(),
): Promise<Transaction> {
  // Doğrulama transaction dışında: geçersiz girdi hiçbir kaydı değiştirmez.
  const values = transactionInputSchema.parse(input);

  await db.$client.withTransactionAsync(async () => {
    const [current] = await db
      .select()
      .from(transactions)
      .where(and(eq(transactions.id, id), isNull(transactions.deletedAt)));
    if (!current) {
      throw new Error('İşlem bulunamadı');
    }

    const date = values.date ?? current.date;
    // Kesim günü yine hesaptan okunur; taksit korunsa bile kart kuralı doğrulanır.
    const statementDay = values.installment
      ? await getInstallmentStatementDay(db, values.accountId)
      : null;

    // Trigger yalnızca aktif alt kalemleri toplar; yenilerini eklemeden önce sil.
    await db
      .update(transactionSplits)
      .set({ deletedAt: now })
      .where(and(eq(transactionSplits.transactionId, id), isNull(transactionSplits.deletedAt)));

    await db
      .update(transactions)
      .set({
        type: values.type,
        accountId: values.accountId,
        toAccountId: values.toAccountId ?? null,
        amountMinor: values.amountMinor,
        // Transferlerde kategori taşınmaz.
        categoryId: values.type === 'transfer' ? null : (values.categoryId ?? null),
        date,
        note: values.note ?? null,
        // Form bu alanı göndermediyse borç hareketinin niyeti korunur.
        debtKind: values.debtKind === undefined ? current.debtKind : (values.debtKind ?? null),
        updatedAt: now,
      })
      .where(eq(transactions.id, id));

    if (values.type !== 'transfer' && values.splits?.length) {
      validateSplits(
        values.amountMinor,
        values.splits.map((split) => ({ amountMinor: split.amountMinor })),
      );
      await db.insert(transactionSplits).values(
        values.splits.map((split) => ({
          id: newId(),
          transactionId: id,
          categoryId: split.categoryId ?? null,
          amountMinor: split.amountMinor,
          note: split.note ?? null,
        })),
      );
      assertSplitTotal(db.$client, id);
    }

    // Nakit iade ana giderle birlikte taşınır; taksit erken dönüşlerinden önce yapılır.
    const cashbackIntent = values.type === 'expense' ? values.cashbackMinor : null;
    if (cashbackIntent !== undefined) {
      await syncCashback(
        db,
        { id, accountId: values.accountId, date },
        cashbackIntent,
        now,
        cashbackIntent != null ? await ensureCashbackCategory(db) : null,
      );
    }

    const oldPlanId = current.installmentPlanId;
    const [oldPlan] = oldPlanId
      ? await db
          .select()
          .from(installmentPlans)
          .where(and(eq(installmentPlans.id, oldPlanId), isNull(installmentPlans.deletedAt)))
      : [];

    // Form bu alanı göndermediyse kullanıcı taksite dokunmadı: plan korunur.
    // Kapatma niyeti yalnızca açıkça gönderilen null ile ifade edilir.
    if (values.installment === undefined) return;

    const dateChanged = new Date(current.date).getTime() !== new Date(date).getTime();
    const keepPlan =
      values.installment != null &&
      oldPlan != null &&
      !dateChanged &&
      current.accountId === values.accountId &&
      current.amountMinor === values.amountMinor &&
      oldPlan.accountId === values.accountId &&
      oldPlan.totalMinor === values.amountMinor &&
      oldPlan.count === values.installment.count &&
      oldPlan.interestMinor === values.installment.interestMinor;

    if (keepPlan) return;

    if (oldPlanId) {
      await db
        .update(installmentItems)
        .set({ deletedAt: now })
        .where(
          and(eq(installmentItems.planId, oldPlanId), isNull(installmentItems.deletedAt)),
        );
      if (oldPlan) {
        await db
          .update(installmentPlans)
          .set({ deletedAt: now })
          .where(eq(installmentPlans.id, oldPlanId));
      }
    }

    if (values.installment && statementDay != null) {
      const schedule: InstallmentItem[] = buildInstallmentSchedule({
        totalMinor: values.amountMinor,
        count: values.installment.count,
        interestMinor: values.installment.interestMinor,
        statementDay,
        purchaseDate: date,
      });
      const planId = newId();
      await db.insert(installmentPlans).values({
        id: planId,
        accountId: values.accountId,
        totalMinor: values.amountMinor,
        count: values.installment.count,
        interestMinor: values.installment.interestMinor,
        firstStatementDate: schedule[0].statementDate,
      });
      await db.insert(installmentItems).values(
        schedule.map((item) => ({
          id: newId(),
          planId,
          seq: item.seq,
          amountMinor: item.amountMinor,
          interestMinor: item.interestMinor,
          statementDate: item.statementDate,
        })),
      );
      await db
        .update(transactions)
        .set({ installmentPlanId: planId, updatedAt: now })
        .where(eq(transactions.id, id));
    } else if (oldPlanId) {
      await db
        .update(transactions)
        .set({ installmentPlanId: null, updatedAt: now })
        .where(eq(transactions.id, id));
    }
  });

  const [updated] = await db.select().from(transactions).where(eq(transactions.id, id));
  return updated;
}

export async function listTransactions(
  db: AppDatabase,
  accountId?: string,
): Promise<Transaction[]> {
  return db
    .select()
    .from(transactions)
    .where(
      accountId
        ? and(isNull(transactions.deletedAt), eq(transactions.accountId, accountId))
        : isNull(transactions.deletedAt),
    )
    .orderBy(transactions.date);
}

export type TransactionForEdit = {
  transaction: Transaction;
  splits: Array<typeof transactionSplits.$inferSelect>;
  plan: typeof installmentPlans.$inferSelect | null;
  /** Gidere bağlı aktif nakit iade geliri; yoksa null. */
  cashback: Transaction | null;
};

/**
 * Düzenleme formunun ilk değerlerini tek çağrıda verir. Nakit iade satırından
 * gelindiyse asıl gider formu açılır. Live query'lerin boş ilk sonucuyla formun
 * yanlış mount edilmesini önler; silinmiş alt kayıtlar ve plan dışarıda bırakılır.
 */
export async function loadTransactionForEdit(
  db: AppDatabase,
  id: string,
): Promise<TransactionForEdit | null> {
  const [found] = await db
    .select()
    .from(transactions)
    .where(and(eq(transactions.id, id), isNull(transactions.deletedAt)));
  if (!found) return null;

  // Nakit iade kendi başına düzenlenmez; bağlı giderin formu açılır.
  let transaction = found;
  if (found.parentTransactionId) {
    const [parent] = await db
      .select()
      .from(transactions)
      .where(
        and(
          eq(transactions.id, found.parentTransactionId),
          isNull(transactions.deletedAt),
        ),
      );
    if (parent) transaction = parent;
  }

  const splits = await db
    .select()
    .from(transactionSplits)
    .where(
      and(
        eq(transactionSplits.transactionId, transaction.id),
        isNull(transactionSplits.deletedAt),
      ),
    );

  const plan = transaction.installmentPlanId
    ? (
        await db
          .select()
          .from(installmentPlans)
          .where(
            and(
              eq(installmentPlans.id, transaction.installmentPlanId),
              isNull(installmentPlans.deletedAt),
            ),
          )
      )[0] ?? null
    : null;

  const cashback =
    transaction.type === 'expense'
      ? (
          await db
            .select()
            .from(transactions)
            .where(
              and(
                eq(transactions.parentTransactionId, transaction.id),
                isNull(transactions.deletedAt),
              ),
            )
        )[0] ?? null
      : null;

  return { transaction, splits, plan, cashback };
}

/**
 * Plan iptali: geçmiş taksitlere dokunulmaz, kalan taksitler ters kayıtla kapanır.
 * Ters kayıtlar installment_items tablosuna negatif tutarlarla yazılır.
 * İptal edilen planın kimliğini döndürür; plan yoksa null.
 */
async function cancelPlanForTransaction(
  db: AppDatabase,
  transactionId: string,
  today: Date,
): Promise<string | null> {
  const [transaction] = await db
    .select()
    .from(transactions)
    .where(and(eq(transactions.id, transactionId), isNull(transactions.deletedAt)));

  if (!transaction?.installmentPlanId) return null;

  const [plan] = await db
    .select()
    .from(installmentPlans)
    .where(and(eq(installmentPlans.id, transaction.installmentPlanId), isNull(installmentPlans.deletedAt)));
  if (!plan) {
    throw new Error(`Taksit planı bulunamadı: ${transaction.installmentPlanId}`);
  }

  const items = await db
    .select()
    .from(installmentItems)
    .where(and(eq(installmentItems.planId, plan.id), isNull(installmentItems.deletedAt)));

  const schedule: InstallmentItem[] = items.map((item) => ({
    seq: item.seq,
    amountMinor: item.amountMinor,
    interestMinor: item.interestMinor,
    statementDate: item.statementDate,
  }));
  const reversals = buildInstallmentReversals(schedule, paidInstallmentCount(items, today));

  if (reversals.length > 0) {
    await db.insert(installmentItems).values(
      reversals.map((item) => ({
        id: newId(),
        planId: plan.id,
        seq: item.seq,
        amountMinor: item.amountMinor,
        interestMinor: item.interestMinor,
        statementDate: item.statementDate,
      })),
    );
  }

  return plan.id;
}

/** Tek işlemde taksit planını iptal eder; çağıran transaction içinde kullanılabilir. */
export async function cancelInstallmentPlanForTransaction(
  db: AppDatabase,
  transactionId: string,
  today: Date = new Date(),
): Promise<void> {
  await db.$client.withTransactionAsync(async () => {
    await cancelPlanForTransaction(db, transactionId, today);
  });
}

export interface PaidInstallmentInfo {
  count: number;
  paidCount: number;
}

/**
 * Silme onayında "İade / iptal" seçeneğinin gösterilmesi için ödenmiş taksit
 * sayısını verir. Taksitli olmayan ya da planı bulunmayan işlemde null döner.
 */
export async function getPaidInstallmentInfo(
  db: AppDatabase,
  id: string,
  today: Date = new Date(),
): Promise<PaidInstallmentInfo | null> {
  const [transaction] = await db
    .select()
    .from(transactions)
    .where(and(eq(transactions.id, id), isNull(transactions.deletedAt)));
  if (!transaction?.installmentPlanId) return null;

  const [plan] = await db
    .select()
    .from(installmentPlans)
    .where(
      and(
        eq(installmentPlans.id, transaction.installmentPlanId),
        isNull(installmentPlans.deletedAt),
      ),
    );
  if (!plan) return null;

  const items = await db
    .select()
    .from(installmentItems)
    .where(and(eq(installmentItems.planId, plan.id), isNull(installmentItems.deletedAt)));

  return { count: plan.count, paidCount: paidInstallmentCount(items, today) };
}

export type TransactionDeleteMode = 'erase' | 'refund';

/**
 * İşlemi yumuşak siler. `erase` hiç girilmemiş gibi davranır: plan kalemlerine
 * dokunmaz, ters kayıt üretmez. `refund` ödenmiş taksitleri bırakıp kalanları
 * ters kayıtla kapatır ve planı `cancelledAt` ile iade olarak işaretler; böylece
 * ödenmiş kısım kart ekstresi, rapor ve bakiyede tutarlı sayılır.
 */
export async function softDeleteTransaction(
  db: AppDatabase,
  id: string,
  today: Date = new Date(),
  mode: TransactionDeleteMode = 'erase',
): Promise<void> {
  await db.$client.withTransactionAsync(async () => {
    const planId = mode === 'refund' ? await cancelPlanForTransaction(db, id, today) : null;
    if (planId) {
      await db
        .update(installmentPlans)
        .set({ cancelledAt: today, updatedAt: today })
        .where(eq(installmentPlans.id, planId));
    }
    await db
      .update(transactions)
      .set({ deletedAt: today })
      .where(and(eq(transactions.id, id), isNull(transactions.deletedAt)));
    // Giderle birlikte silinen nakit iade aynı damgayı taşır; böylece birlikte geri gelir.
    await db
      .update(transactions)
      .set({ deletedAt: today, updatedAt: today })
      .where(
        and(eq(transactions.parentTransactionId, id), isNull(transactions.deletedAt)),
      );
  });
}

/**
 * Tek işlemi Silinenler'den geri alır. Ters kayıtlar negatif tutarlarıyla ayırt
 * edilir; silme zaman damgasıyla tombstonelanınca plan eski hâline döner.
 */
export async function restoreTransaction(
  db: AppDatabase,
  id: string,
  now: Date = new Date(),
): Promise<void> {
  await db.$client.withTransactionAsync(async () => {
    const [transaction] = await db.select().from(transactions).where(eq(transactions.id, id));
    if (!transaction) throw new Error('İşlem bulunamadı');
    if (!transaction.deletedAt) throw new Error('İşlem silinmiş değil');

    if (transaction.parentTransactionId) {
      const [parent] = await db
        .select()
        .from(transactions)
        .where(eq(transactions.id, transaction.parentTransactionId));
      if (!parent || parent.deletedAt) throw new Error('Önce gideri geri alın.');
    }

    const deletedAt = new Date(transaction.deletedAt);

    const [account] = await db
      .select({ id: accounts.id, deletedAt: accounts.deletedAt })
      .from(accounts)
      .where(eq(accounts.id, transaction.accountId));
    if (!account || account.deletedAt) throw new Error('Önce hesabı geri alın.');

    await db
      .update(transactions)
      .set({ deletedAt: null, updatedAt: now })
      .where(eq(transactions.id, id));

    // Giderle aynı silme damgasını taşıyan nakit iade birlikte geri gelir.
    await db
      .update(transactions)
      .set({ deletedAt: null, updatedAt: now })
      .where(
        and(
          eq(transactions.parentTransactionId, id),
          eq(transactions.deletedAt, deletedAt),
        ),
      );

    if (transaction.installmentPlanId) {
      await db
        .update(installmentItems)
        // Silme zamanı, ters kaydın hangi silmeye ait olduğunu da gösterir.
        .set({ deletedAt: new Date(transaction.deletedAt) })
        .where(
          and(
            eq(installmentItems.planId, transaction.installmentPlanId),
            isNull(installmentItems.deletedAt),
            lt(installmentItems.amountMinor, 0),
          ),
        );
      // İade işareti temizlenir; plan ve tüm kalemler silmeden önceki hâline döner.
      await db
        .update(installmentPlans)
        .set({ cancelledAt: null, updatedAt: now })
        .where(eq(installmentPlans.id, transaction.installmentPlanId));
    }
  });
}

/** Dahili: çağıran SQLite transaction'ı açar; birden fazla işlem için kullanılır. */
export async function purgeTransactionRows(
  db: AppDatabase,
  ids: readonly string[],
): Promise<void> {
  if (ids.length === 0) return;

  // Bağlı nakit iade gelirleri de fiziksel olarak kalksın (tek seviye yeterli).
  const childIds = (
    await db
      .select({ id: transactions.id })
      .from(transactions)
      .where(inArray(transactions.parentTransactionId, [...ids]))
  ).map((row) => row.id);
  const allIds = [...new Set([...ids, ...childIds])];

  const planIds = (
    await db
      .select({ planId: transactions.installmentPlanId })
      .from(transactions)
      .where(inArray(transactions.id, allIds))
  )
    .map((row) => row.planId)
    .filter((planId): planId is string => planId != null);

  if (planIds.length > 0) {
    await db.delete(installmentItems).where(inArray(installmentItems.planId, planIds));
    await db.delete(installmentPlans).where(inArray(installmentPlans.id, planIds));
  }
  await db.delete(transactionSplits).where(inArray(transactionSplits.transactionId, allIds));
  await db.delete(transactions).where(inArray(transactions.id, allIds));
}

/** Zaten yumuşak silinmiş tek işlemi split ve taksit kayıtlarıyla birlikte siler. */
export async function purgeTransaction(db: AppDatabase, id: string): Promise<void> {
  await db.$client.withTransactionAsync(async () => {
    const [transaction] = await db.select().from(transactions).where(eq(transactions.id, id));
    if (!transaction) throw new Error('İşlem bulunamadı');
    if (!transaction.deletedAt) throw new Error('Yalnız silinmiş işlem kalıcı olarak silinebilir');
    await purgeTransactionRows(db, [id]);
  });
}
