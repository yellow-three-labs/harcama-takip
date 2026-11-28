import { toTransactionsCsv, type CsvTransactionRow } from '../csv';

const BOM = '\uFEFF';
const HEADER = `${BOM}Tarih;Tür;Hesap;Kategori;Tutar;Not`;

const row: CsvTransactionRow = {
  date: '2026-01-05',
  type: 'expense',
  account: 'Nakit',
  category: 'Market',
  amountMinor: 125075,
  note: 'Haftalık alışveriş',
};

describe('toTransactionsCsv', () => {
  it('UTF-8 BOM ve Türkçe başlıkla başlar', () => {
    expect(toTransactionsCsv([])).toBe(HEADER);
  });

  it('tarihi gg.aa.yyyy, türü Türkçe, tutarı binlik ayıracı olmadan yazar', () => {
    const csv = toTransactionsCsv([row]);

    expect(csv.split('\n')[1]).toBe('05.01.2026;Gider;Nakit;Market;1250,75;Haftalık alışveriş');
  });

  it.each([
    [5, '0,05'],
    [100000, '1000,00'],
    [123456789, '1234567,89'],
  ])('%i kuruşu %s olarak yazar', (amountMinor, expected) => {
    const csv = toTransactionsCsv([{ ...row, amountMinor, note: null }]);

    expect(csv.split('\n')[1]).toBe(`05.01.2026;Gider;Nakit;Market;${expected};`);
  });

  it('Date girdisini de gg.aa.yyyy biçiminde yazar', () => {
    const csv = toTransactionsCsv([{ ...row, date: new Date(2026, 0, 5, 13, 30) }]);

    expect(csv.split('\n')[1]).toContain('05.01.2026;Gider;');
  });

  it('not içindeki ;, çift tırnak ve satır sonlarını kaçırır', () => {
    const csv = toTransactionsCsv([
      { ...row, note: 'Kahve; "filtre"\r\nikinci satır' },
    ]);
    const dataLine = csv.slice(csv.indexOf('\n') + 1);

    expect(dataLine).toBe(
      '05.01.2026;Gider;Nakit;Market;1250,75;"Kahve; ""filtre""\r\nikinci satır"',
    );
  });

  it('transfer satırında hedef hesabı kategori sütununa yazar', () => {
    const csv = toTransactionsCsv([
      {
        ...row,
        type: 'transfer',
        category: 'Transfer',
        toAccount: 'Banka',
        amountMinor: 50000,
        note: null,
      },
    ]);

    expect(csv.split('\n')[1]).toBe('05.01.2026;Transfer;Nakit;Nakit → Banka;500,00;');
  });

  it('hedef hesapsız transferde kategori boş kalır', () => {
    const csv = toTransactionsCsv([
      { ...row, type: 'transfer', category: null, note: null },
    ]);

    expect(csv.split('\n')[1]).toBe('05.01.2026;Transfer;Nakit;;1250,75;');
  });

  it('geçersiz tarih, kuruş ve tür değerlerini reddeder', () => {
    expect(() => toTransactionsCsv([{ ...row, date: 'yarın' }])).toThrow(/Geçersiz işlem tarihi/);
    expect(() => toTransactionsCsv([{ ...row, amountMinor: 12.5 }])).toThrow(/tamsayı/);
    expect(() =>
      toTransactionsCsv([{ ...row, type: 'bogus' as CsvTransactionRow['type'] }]),
    ).toThrow(/Bilinmeyen işlem türü/);
  });
});
