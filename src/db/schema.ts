import { index, integer, sqliteTable, text } from 'drizzle-orm/sqlite-core';

import { newId } from './uuid';

/** Tüm tablolarda ortak tombstone ve zaman damgası kolonları. */
const timestamps = {
  createdAt: integer('created_at', { mode: 'timestamp' })
    .notNull()
    .$defaultFn(() => new Date()),
  updatedAt: integer('updated_at', { mode: 'timestamp' })
    .notNull()
    .$defaultFn(() => new Date())
    .$onUpdateFn(() => new Date()),
  deletedAt: integer('deleted_at', { mode: 'timestamp' }),
};

/** UUID'ler istemcide expo-crypto ile üretilir; sunucu/senkronizasyon yok. */
const primaryId = () => text('id').primaryKey().$defaultFn(() => newId());

export const accounts = sqliteTable(
  'accounts',
  {
    id: primaryId(),
    name: text('name').notNull(),
    type: text('type', { enum: ['cash', 'bank', 'credit_card', 'person'] }).notNull(),
    currency: text('currency').notNull().default('TRY'),
    openingBalanceMinor: integer('opening_balance_minor').notNull().default(0),
    /** Yalnız kişi hesabındaki eski borcun tarihi; para hesaplarında null. */
    openingDate: integer('opening_date', { mode: 'timestamp' }),
    note: text('note'),
    statementDay: integer('statement_day'),
    dueDay: integer('due_day'),
    creditLimitMinor: integer('credit_limit_minor'),
    archived: integer('archived', { mode: 'boolean' }).notNull().default(false),
    ...timestamps,
  },
  (table) => [index('accounts_active_idx').on(table.deletedAt, table.type)],
);

export const categories = sqliteTable(
  'categories',
  {
    id: primaryId(),
    name: text('name').notNull(),
    kind: text('kind', { enum: ['income', 'expense'] }).notNull(),
    parentId: text('parent_id'),
    icon: text('icon'),
    color: text('color'),
    currency: text('currency').notNull().default('TRY'),
    ...timestamps,
  },
  (table) => [index('categories_kind_idx').on(table.kind, table.deletedAt)],
);

export const recurringRules = sqliteTable(
  'recurring_rules',
  {
    id: primaryId(),
    name: text('name').notNull(),
    type: text('type', { enum: ['income', 'expense', 'transfer'] }).notNull(),
    accountId: text('account_id')
      .notNull()
      .references(() => accounts.id),
    toAccountId: text('to_account_id'),
    categoryId: text('category_id').references(() => categories.id),
    /** null = değişken tutar (tutar her dönem kullanıcıdan alınır). */
    amountMinor: integer('amount_minor'),
    note: text('note'),
    /** null = yalnız şablon (zamanlama yok). */
    frequency: text('frequency', { enum: ['monthly', 'weekly', 'yearly'] }),
    dayOfMonth: integer('day_of_month'),
    weekday: integer('weekday'),
    monthOfYear: integer('month_of_year'),
    nextDueDate: integer('next_due_date', { mode: 'timestamp' }),
    endDate: integer('end_date', { mode: 'timestamp' }),
    paused: integer('paused', { mode: 'boolean' }).notNull().default(false),
    currency: text('currency').notNull().default('TRY'),
    ...timestamps,
  },
  (table) => [index('recurring_rules_due_idx').on(table.deletedAt, table.nextDueDate)],
);

export const transactions = sqliteTable(
  'transactions',
  {
    id: primaryId(),
    type: text('type', { enum: ['income', 'expense', 'transfer'] }).notNull(),
    accountId: text('account_id')
      .notNull()
      .references(() => accounts.id),
    toAccountId: text('to_account_id'),
    amountMinor: integer('amount_minor').notNull(),
    categoryId: text('category_id').references(() => categories.id),
    date: integer('date', { mode: 'timestamp' })
      .notNull()
      .$defaultFn(() => new Date()),
    note: text('note'),
    installmentPlanId: text('installment_plan_id'),
    /** Nakit iade (cashback) geliri, iadeyi doğuran gideri işaret eder. */
    parentTransactionId: text('parent_transaction_id'),
    /** Bu işlem hangi tekrarlayan kuraldan oluştu (şablondan doldurulan işlemde boş). */
    recurringRuleId: text('recurring_rule_id').references(() => recurringRules.id),
    currency: text('currency').notNull().default('TRY'),
    debtKind: text('debt_kind', {
      enum: ['lend', 'borrow', 'payment_received', 'payment_made'],
    }),
    ...timestamps,
  },
  (table) => [
    index('transactions_account_date_idx').on(table.accountId, table.date),
    index('transactions_plan_idx').on(table.installmentPlanId),
    index('transactions_parent_idx').on(table.parentTransactionId),
    index('transactions_recurring_idx').on(table.recurringRuleId),
  ],
);

export const transactionSplits = sqliteTable(
  'transaction_splits',
  {
    id: primaryId(),
    transactionId: text('transaction_id')
      .notNull()
      .references(() => transactions.id),
    categoryId: text('category_id').references(() => categories.id),
    amountMinor: integer('amount_minor').notNull(),
    note: text('note'),
    currency: text('currency').notNull().default('TRY'),
    ...timestamps,
  },
  (table) => [index('splits_transaction_idx').on(table.transactionId)],
);

export const installmentPlans = sqliteTable(
  'installment_plans',
  {
    id: primaryId(),
    accountId: text('account_id')
      .notNull()
      .references(() => accounts.id),
    totalMinor: integer('total_minor').notNull(),
    count: integer('count').notNull(),
    interestMinor: integer('interest_minor').notNull().default(0),
    firstStatementDate: integer('first_statement_date', { mode: 'timestamp' }).notNull(),
    /** "İade / iptal" modunda silinen alışverişin iade zamanı; normal planda null. */
    cancelledAt: integer('cancelled_at', { mode: 'timestamp' }),
    currency: text('currency').notNull().default('TRY'),
    ...timestamps,
  },
  (table) => [index('plans_account_idx').on(table.accountId)],
);

export const installmentItems = sqliteTable(
  'installment_items',
  {
    id: primaryId(),
    planId: text('plan_id')
      .notNull()
      .references(() => installmentPlans.id),
    seq: integer('seq').notNull(),
    amountMinor: integer('amount_minor').notNull(),
    interestMinor: integer('interest_minor').notNull().default(0),
    statementDate: integer('statement_date', { mode: 'timestamp' }).notNull(),
    currency: text('currency').notNull().default('TRY'),
    ...timestamps,
  },
  (table) => [index('installment_items_plan_seq_idx').on(table.planId, table.seq)],
);

export type Account = typeof accounts.$inferSelect;
export type NewAccount = typeof accounts.$inferInsert;
export type Category = typeof categories.$inferSelect;
export type Transaction = typeof transactions.$inferSelect;
export type NewTransaction = typeof transactions.$inferInsert;
export type InstallmentPlan = typeof installmentPlans.$inferSelect;
export type InstallmentItemRow = typeof installmentItems.$inferSelect;

export type RecurringRule = typeof recurringRules.$inferSelect;
export type NewRecurringRule = typeof recurringRules.$inferInsert;
