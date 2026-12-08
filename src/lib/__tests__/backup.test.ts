import { format } from 'date-fns';

import {
  accountInsertFromBackup,
  installmentPlanInsertFromBackup,
  parseBackup,
  recurringRuleInsertFromBackup,
  serializeBackup,
  type BackupData,
} from '../backup';

const EXPORTED_AT = new Date('2026-01-15T10:30:00.000Z');

const backupData: BackupData = {
  accounts: [
    {
      id: 'acc-1',
      name: 'Nakit',
      type: 'cash',
      currency: 'TRY',
      openingBalanceMinor: 125075,
      openingDate: null,
      note: null,
      statementDay: null,
      dueDay: null,
      creditLimitMinor: null,
      archived: false,
      createdAt: new Date('2026-01-01T00:00:00.000Z'),
      updatedAt: new Date('2026-01-02T00:00:00.000Z'),
      deletedAt: null,
    },
  ],
  categories: [
    {
      id: 'cat-1',
      name: 'Market',
      kind: 'expense',
      parentId: null,
      icon: 'cart',
      color: '#ff0000',
      currency: 'TRY',
      createdAt: new Date('2026-01-01T00:00:00.000Z'),
      updatedAt: new Date('2026-01-01T00:00:00.000Z'),
      deletedAt: null,
    },
  ],
  transactions: [
    {
      id: 'txn-1',
      type: 'expense',
      accountId: 'acc-1',
      toAccountId: null,
      amountMinor: 125075,
      categoryId: 'cat-1',
      date: new Date('2026-01-05T12:00:00.000Z'),
      note: 'Haftalık alışveriş',
      debtKind: null,
      installmentPlanId: null,
      parentTransactionId: null,
      recurringRuleId: null,
      currency: 'TRY',
      createdAt: new Date('2026-01-05T12:00:00.000Z'),
      updatedAt: new Date('2026-01-05T12:00:00.000Z'),
      deletedAt: null,
    },
  ],
  transactionSplits: [
    {
      id: 'split-1',
      transactionId: 'txn-1',
      categoryId: 'cat-1',
      amountMinor: 125075,
      note: null,
      currency: 'TRY',
      createdAt: new Date('2026-01-05T12:00:00.000Z'),
      updatedAt: new Date('2026-01-05T12:00:00.000Z'),
      deletedAt: null,
    },
  ],
  installmentPlans: [
    {
      id: 'plan-1',
      accountId: 'acc-1',
      totalMinor: 300000,
      count: 3,
      interestMinor: 1500,
      firstStatementDate: new Date('2026-02-01T00:00:00.000Z'),
      cancelledAt: null,
      currency: 'TRY',
      createdAt: new Date('2026-01-01T00:00:00.000Z'),
      updatedAt: new Date('2026-01-01T00:00:00.000Z'),
      deletedAt: null,
    },
  ],
  installmentItems: [
    {
      id: 'item-1',
      planId: 'plan-1',
      seq: 1,
      amountMinor: 100000,
      interestMinor: 500,
      statementDate: new Date('2026-02-01T00:00:00.000Z'),
      currency: 'TRY',
      createdAt: new Date('2026-01-01T00:00:00.000Z'),
      updatedAt: new Date('2026-01-01T00:00:00.000Z'),
      deletedAt: null,
    },
  ],
  recurringRules: [],
};

const emptyBackup: BackupData = {
  accounts: [],
  categories: [],
  transactions: [],
  transactionSplits: [],
  installmentPlans: [],
  installmentItems: [],
  recurringRules: [],
};

describe('serializeBackup', () => {
  it('sabit dışa aktarma tarihiyle meta veriyi ve ISO tarihlerini üretir', () => {
    const snapshot = serializeBackup(backupData, EXPORTED_AT);

    expect(snapshot.format).toBe('harcama-takip-backup');
    expect(snapshot.version).toBe(1);
    expect(snapshot.exportedAt).toBe('2026-01-15T10:30:00.000Z');
    expect(snapshot.accounts[0].createdAt).toBe('2026-01-01T00:00:00.000Z');
    expect(snapshot.accounts[0].openingDate).toBeNull();
    expect(snapshot.accounts[0].deletedAt).toBeNull();
    expect(snapshot.transactions[0].date).toBe('2026-01-05T12:00:00.000Z');
    expect(snapshot.installmentPlans[0].firstStatementDate).toBe('2026-02-01T00:00:00.000Z');
    expect(snapshot.installmentItems[0].statementDate).toBe('2026-02-01T00:00:00.000Z');
  });

  it('dışa aktarma tarihi verilmezse şu anki zamanı kullanır', () => {
    const before = Date.now();
    const snapshot = serializeBackup(emptyBackup);
    const exported = new Date(snapshot.exportedAt).getTime();

    expect(exported).toBeGreaterThanOrEqual(before);
    expect(exported).toBeLessThanOrEqual(Date.now());
  });

  it('kişi hesabının eski borç tarihini ISO metne çevirir', () => {
    const openingDate = new Date('2026-11-28T00:00:00.000Z');
    const withPerson: BackupData = {
      ...backupData,
      accounts: [
        ...backupData.accounts,
        {
          ...backupData.accounts[0],
          id: 'person-1',
          name: 'Abim',
          type: 'person',
          openingBalanceMinor: 200000,
          openingDate,
        },
      ],
    };

    const snapshot = serializeBackup(withPerson, EXPORTED_AT);

    expect(snapshot.accounts[1].openingDate).toBe(openingDate.toISOString());
    expect(parseBackup(JSON.stringify(snapshot))).toEqual(snapshot);
  });

  it('nakit iade bağını yedeğe taşır', () => {
    const withCashback: BackupData = {
      ...backupData,
      transactions: [
        { ...backupData.transactions[0], id: 'txn-cashback', type: 'income', parentTransactionId: 'txn-1' },
      ],
    };

    const snapshot = serializeBackup(withCashback, EXPORTED_AT);

    expect(snapshot.transactions[0].parentTransactionId).toBe('txn-1');
    expect(parseBackup(JSON.stringify(snapshot))).toEqual(snapshot);
  });

  it('boş listeleri korur', () => {
    const snapshot = serializeBackup(emptyBackup, EXPORTED_AT);

    expect(snapshot.accounts).toEqual([]);
    expect(snapshot.transactions).toEqual([]);
    expect(snapshot.installmentItems).toEqual([]);
  });

  it('yumuşak silinmiş kayıtları deleted_at zaman damgasıyla taşır', () => {
    const deletedAt = new Date('2026-01-20T09:00:00.000Z');
    const withTrash: BackupData = {
      ...backupData,
      accounts: [{ ...backupData.accounts[0], deletedAt }],
      transactions: [{ ...backupData.transactions[0], deletedAt }],
    };

    const snapshot = serializeBackup(withTrash, EXPORTED_AT);
    expect(snapshot.accounts[0].deletedAt).toBe(deletedAt.toISOString());
    expect(snapshot.transactions[0].deletedAt).toBe(deletedAt.toISOString());
    expect(parseBackup(JSON.stringify(snapshot))).toEqual(snapshot);
  });

  it('iade edilmiş planın cancelledAt tarihini ISO metne çevirir', () => {
    const cancelledAt = new Date('2026-10-20T00:00:00.000Z');
    const withRefund: BackupData = {
      ...backupData,
      installmentPlans: [{ ...backupData.installmentPlans[0], cancelledAt }],
    };

    const snapshot = serializeBackup(withRefund, EXPORTED_AT);

    expect(snapshot.installmentPlans[0].cancelledAt).toBe(cancelledAt.toISOString());
    expect(parseBackup(JSON.stringify(snapshot))).toEqual(snapshot);
  });
});

describe('parseBackup', () => {
  it('serialize sonucunu değiştirmeden geri döndürür (gidiş-dönüş)', () => {
    const snapshot = serializeBackup(backupData, EXPORTED_AT);

    expect(parseBackup(JSON.stringify(snapshot))).toEqual(snapshot);
  });

  it('boş listeli yedeği doğrular', () => {
    const snapshot = serializeBackup(emptyBackup, EXPORTED_AT);

    expect(parseBackup(JSON.stringify(snapshot))).toEqual(snapshot);
  });

  it('openingDate alanı olmayan eski yedeği null ile kabul eder', () => {
    const snapshot = JSON.parse(JSON.stringify(serializeBackup(backupData, EXPORTED_AT))) as {
      accounts: Record<string, unknown>[];
    };
    delete snapshot.accounts[0].openingDate;

    const parsed = parseBackup(JSON.stringify(snapshot));

    expect(parsed.accounts[0].openingDate).toBeNull();
  });

  it('cancelledAt alanı olmayan eski yedeği null ile kabul eder', () => {
    const snapshot = JSON.parse(JSON.stringify(serializeBackup(backupData, EXPORTED_AT))) as {
      installmentPlans: Record<string, unknown>[];
    };
    delete snapshot.installmentPlans[0].cancelledAt;

    const parsed = parseBackup(JSON.stringify(snapshot));

    expect(parsed.installmentPlans[0].cancelledAt).toBeNull();
  });

  it('parentTransactionId alanı olmayan eski yedeği null ile kabul eder', () => {
    const snapshot = JSON.parse(JSON.stringify(serializeBackup(backupData, EXPORTED_AT))) as {
      transactions: Record<string, unknown>[];
    };
    delete snapshot.transactions[0].parentTransactionId;

    const parsed = parseBackup(JSON.stringify(snapshot));

    expect(parsed.transactions[0].parentTransactionId).toBeNull();
  });

  it('recurringRuleId alanı olmayan eski yedeği null ile kabul eder', () => {
    const snapshot = JSON.parse(JSON.stringify(serializeBackup(backupData, EXPORTED_AT))) as {
      transactions: Record<string, unknown>[];
    };
    delete snapshot.transactions[0].recurringRuleId;

    const parsed = parseBackup(JSON.stringify(snapshot));

    expect(parsed.transactions[0].recurringRuleId).toBeNull();
  });

  it('recurringRules alanı olmayan eski yedeği boş liste ile kabul eder', () => {
    const snapshot = JSON.parse(JSON.stringify(serializeBackup(backupData, EXPORTED_AT))) as Record<string, unknown>;
    delete snapshot.recurringRules;

    const parsed = parseBackup(JSON.stringify(snapshot));

    expect(parsed.recurringRules).toEqual([]);
  });

  it('bozuk JSON için Türkçe hata fırlatır', () => {
    expect(() => parseBackup('{ bozuk')).toThrow(/JSON/);
  });

  it('nesne olmayan JSON için Türkçe hata fırlatır', () => {
    expect(() => parseBackup('null')).toThrow(/Geçersiz yedek verisi/);
    expect(() => parseBackup('[]')).toThrow(/Geçersiz yedek verisi/);
  });

  it('eksik alanı olan yedeği reddeder', () => {
    const snapshot = JSON.parse(JSON.stringify(serializeBackup(backupData, EXPORTED_AT))) as {
      transactions: Record<string, unknown>[];
    };
    delete snapshot.transactions[0].amountMinor;

    expect(() => parseBackup(JSON.stringify(snapshot))).toThrow(/Geçersiz yedek verisi/);
  });

  it('bilinmeyen format için açıklayıcı hata fırlatır', () => {
    const snapshot = serializeBackup(backupData, EXPORTED_AT);

    expect(() => parseBackup(JSON.stringify({ ...snapshot, format: 'baska-arac' }))).toThrow(
      'Bilinmeyen yedek formatı: baska-arac',
    );
  });

  it('desteklenmeyen sürüm için açıklayıcı hata fırlatır', () => {
    const snapshot = serializeBackup(backupData, EXPORTED_AT);

    expect(() => parseBackup(JSON.stringify({ ...snapshot, version: 2 }))).toThrow(
      'Desteklenmeyen yedek sürümü: 2',
    );
  });

  it('geçersiz enum, tarih ve kuruş değerlerini reddeder', () => {
    const snapshot = serializeBackup(backupData, EXPORTED_AT);

    const invalidType = { ...snapshot, transactions: [{ ...snapshot.transactions[0], type: 'bogus' }] };
    expect(() => parseBackup(JSON.stringify(invalidType))).toThrow(/Geçersiz yedek verisi/);

    const invalidDate = { ...snapshot, exportedAt: 'yarın' };
    expect(() => parseBackup(JSON.stringify(invalidDate))).toThrow(/Geçersiz yedek verisi/);

    const invalidMinor = {
      ...snapshot,
      transactions: [{ ...snapshot.transactions[0], amountMinor: 12.5 }],
    };
    expect(() => parseBackup(JSON.stringify(invalidMinor))).toThrow(/Geçersiz yedek verisi/);
  });
});

describe('accountInsertFromBackup', () => {
  it('yedeklenen eski borç tarihini aynı günle geri yükler', () => {
    const openingDate = new Date('2026-11-28T00:00:00.000Z');
    const snapshot = serializeBackup(
      {
        ...backupData,
        accounts: [
          { ...backupData.accounts[0], id: 'person-1', type: 'person', openingDate },
        ],
      },
      EXPORTED_AT,
    );

    const parsed = parseBackup(JSON.stringify(snapshot));
    const insert = accountInsertFromBackup(parsed.accounts[0]);

    expect(insert.openingDate).toBeInstanceOf(Date);
    expect(format(insert.openingDate!, 'yyyy-MM-dd')).toBe(format(openingDate, 'yyyy-MM-dd'));
  });

  it('openingDate alanı olmayan eski yedekte null yazar', () => {
    const snapshot = JSON.parse(JSON.stringify(serializeBackup(backupData, EXPORTED_AT))) as {
      accounts: Record<string, unknown>[];
    };
    delete snapshot.accounts[0].openingDate;

    const parsed = parseBackup(JSON.stringify(snapshot));
    const insert = accountInsertFromBackup(parsed.accounts[0]);

    expect(parsed.accounts[0].openingDate).toBeNull();
    expect(insert.openingDate).toBeNull();
  });

  it('diğer hesap alanlarını ve tarihleri korur', () => {
    const parsed = parseBackup(JSON.stringify(serializeBackup(backupData, EXPORTED_AT)));
    const insert = accountInsertFromBackup(parsed.accounts[0]);

    expect(insert).toMatchObject({
      id: 'acc-1',
      name: 'Nakit',
      type: 'cash',
      currency: 'TRY',
      openingBalanceMinor: 125075,
      note: null,
      archived: false,
      deletedAt: null,
    });
    expect(insert.createdAt).toEqual(new Date('2026-01-01T00:00:00.000Z'));
    expect(insert.updatedAt).toEqual(new Date('2026-01-02T00:00:00.000Z'));
  });
});

describe('recurring rules backup', () => {
  it('tekrarlayan kuralı ve işlemin recurringRuleId bağını taşır', () => {
    const withRule: BackupData = {
      ...backupData,
      transactions: [
        { ...backupData.transactions[0], recurringRuleId: 'rule-1' },
      ],
      recurringRules: [
        {
          id: 'rule-1',
          name: 'Kira',
          type: 'expense',
          accountId: 'acc-1',
          toAccountId: null,
          categoryId: 'cat-1',
          amountMinor: 1500000,
          note: 'Aylık',
          frequency: 'monthly',
          dayOfMonth: 1,
          weekday: null,
          monthOfYear: null,
          nextDueDate: new Date('2026-04-01T00:00:00.000Z'),
          endDate: null,
          paused: false,
          currency: 'TRY',
          createdAt: new Date('2026-01-01T00:00:00.000Z'),
          updatedAt: new Date('2026-01-01T00:00:00.000Z'),
          deletedAt: null,
        },
      ],
    };

    const snapshot = serializeBackup(withRule, EXPORTED_AT);
    expect(snapshot.transactions[0].recurringRuleId).toBe('rule-1');
    expect(snapshot.recurringRules[0].name).toBe('Kira');
    expect(snapshot.recurringRules[0].nextDueDate).toBe('2026-04-01T00:00:00.000Z');

    const parsed = parseBackup(JSON.stringify(snapshot));
    expect(parsed).toEqual(snapshot);

    const insert = recurringRuleInsertFromBackup(parsed.recurringRules[0]);
    expect(insert.nextDueDate).toEqual(new Date('2026-04-01T00:00:00.000Z'));
    expect(insert.amountMinor).toBe(1500000);
    expect(insert.paused).toBe(false);
  });
});

describe('installmentPlanInsertFromBackup', () => {
  it('iade işaretini ve plan tarihlerini korur', () => {
    const cancelledAt = new Date('2026-10-20T00:00:00.000Z');
    const snapshot = serializeBackup(
      {
        ...backupData,
        installmentPlans: [{ ...backupData.installmentPlans[0], cancelledAt }],
      },
      EXPORTED_AT,
    );
    const parsed = parseBackup(JSON.stringify(snapshot));
    const insert = installmentPlanInsertFromBackup(parsed.installmentPlans[0]);

    expect(insert.cancelledAt).toEqual(cancelledAt);
    expect(insert.firstStatementDate).toEqual(new Date('2026-02-01T00:00:00.000Z'));
    expect(insert).toMatchObject({
      id: 'plan-1',
      accountId: 'acc-1',
      totalMinor: 300000,
      count: 3,
      interestMinor: 1500,
      deletedAt: null,
    });
  });

  it('cancelledAt alanı olmayan eski yedekte null yazar', () => {
    const snapshot = JSON.parse(JSON.stringify(serializeBackup(backupData, EXPORTED_AT))) as {
      installmentPlans: Record<string, unknown>[];
    };
    delete snapshot.installmentPlans[0].cancelledAt;

    const parsed = parseBackup(JSON.stringify(snapshot));
    const insert = installmentPlanInsertFromBackup(parsed.installmentPlans[0]);

    expect(parsed.installmentPlans[0].cancelledAt).toBeNull();
    expect(insert.cancelledAt).toBeNull();
  });
});
