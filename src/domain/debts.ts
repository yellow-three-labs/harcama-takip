import { computeBalance } from './balance';
import { sumMinor } from './money';
import type { BalanceEntry } from './types';

/** Kişi hesabının bakiyesi: pozitif = bana borçlu, negatif = ben borçluyum. */
export interface DebtPerson {
  id: string;
  name: string;
  openingBalanceMinor: number;
  /** Eski borcun tarihi; yoksa (eski kayıtlar) null/undefined olabilir. */
  openingDate?: Date | string | null;
}

/** Hareket geçmişi ve son hareket tarihi için asgari işlem alanları. */
export interface DebtEntry extends BalanceEntry {
  id?: string | null;
  date?: Date | string | null;
  deletedAt?: Date | string | null;
}

export interface DebtRow {
  id: string;
  name: string;
  balanceMinor: number;
  lastActivity: Date | null;
}

export interface DebtSummary {
  /** Pozitif bakiyelerin toplamı (alacaklarım). */
  receivableMinor: number;
  /** Negatif bakiyelerin mutlak toplamı (borçlarım). */
  payableMinor: number;
  receivables: DebtRow[];
  payables: DebtRow[];
  closed: DebtRow[];
}

/** Kişi ekleme formundaki "mevcut durum" yönü. */
export type DebtSide = 'owed_to_me' | 'i_owe';

/** Dört borç hareketinin transfer yönü ve kayıtlanan niyeti. */
export type DebtMoveKind = 'lend' | 'borrow' | 'payment_received' | 'payment_made';

export type DebtDirection = 'to_person' | 'from_person';

export const debtMoveKinds: readonly DebtMoveKind[] = [
  'lend',
  'borrow',
  'payment_received',
  'payment_made',
];

export const debtMoveLabels: Readonly<Record<DebtMoveKind, string>> = {
  lend: 'Borç ver',
  borrow: 'Borç al',
  payment_received: 'Ödeme al',
  payment_made: 'Ödeme yap',
};

export function isDebtMoveKind(value: unknown): value is DebtMoveKind {
  return typeof value === 'string' && debtMoveKinds.some((kind) => kind === value);
}

export const debtMoveDirection: Readonly<Record<DebtMoveKind, DebtDirection>> = {
  lend: 'to_person',
  payment_made: 'to_person',
  borrow: 'from_person',
  payment_received: 'from_person',
};

/**
 * Kişi ekleme formundaki iki kayıt seçeneğinin, seçilen yöne göre sonucu
 * doğrudan söyleyen etiketleri. `keep` eski borç (hesaba dokunmaz),
 * `affect` şimdi gerçekleşen hareket (parayı hesaptan/hesaba taşır).
 */
export function debtAccountEffectLabels(side: DebtSide): { affect: string; keep: string } {
  return side === 'owed_to_me'
    ? { affect: 'Hesabımdan düşülsün', keep: 'Hesabımdan düşülmesin' }
    : { affect: 'Hesabıma eklensin', keep: 'Hesabıma eklenmesin' };
}

/** "Bana borçlu ₺x" pozitif, "Ben borçluyum ₺x" negatif açılış bakiyesi yazar. */
export function openingBalanceForDebt(side: DebtSide, amountMinor: number): number {
  return side === 'owed_to_me' ? amountMinor : -amountMinor;
}

/**
 * Kişi eklerken seçilen yönün hareket niyeti. "Bana borçlu" para benden
 * kişiye gittiği için `lend`, "Ben borçluyum" kişiden bana geldiği için `borrow`.
 */
export function debtMoveForSide(side: DebtSide): DebtMoveKind {
  return side === 'owed_to_me' ? 'lend' : 'borrow';
}

export function debtBalanceAfter(
  balanceMinor: number,
  direction: DebtDirection,
  amountMinor: number,
): number {
  return direction === 'to_person'
    ? sumMinor([balanceMinor, amountMinor])
    : sumMinor([balanceMinor, -amountMinor]);
}

/**
 * Yalnızca ödeme hareketlerinde borçtan fazla ödenen kısmı verir; borç verme
 * ve borç alma yeni borç açar, fazla ödeme sayılmaz.
 */
export function debtOverpaymentMinor(
  balanceMinor: number,
  kind: DebtMoveKind,
  amountMinor: number,
): number {
  if (kind === 'payment_received' && balanceMinor > 0) {
    return Math.max(0, amountMinor - balanceMinor);
  }
  if (kind === 'payment_made' && balanceMinor < 0) {
    return Math.max(0, amountMinor + balanceMinor);
  }
  return 0;
}

function toDateOrNull(value: Date | string | null | undefined): Date | null {
  const time =
    value instanceof Date ? value.getTime() : typeof value === 'string' ? Date.parse(value) : NaN;
  if (!Number.isFinite(time)) return null;
  const date = new Date(time);
  return Number.isNaN(date.getTime()) ? null : date;
}

function activityDate(entry: DebtEntry, personId: string): Date | null {
  if (entry.deletedAt || (entry.accountId !== personId && entry.toAccountId !== personId)) {
    return null;
  }
  return toDateOrNull(entry.date);
}

/**
 * Kişi hesaplarını mevcut computeBalance ile özetler. Alacaklar, borçlar ve
 * kapananlar ayrı listelerde döner; bakiyeler pozitif alacak, negatif borçtur.
 */
export function summarizeDebts(
  people: readonly DebtPerson[],
  entries: readonly DebtEntry[],
): DebtSummary {
  const receivables: DebtRow[] = [];
  const payables: DebtRow[] = [];
  const closed: DebtRow[] = [];
  const activeEntries = entries.filter((entry) => !entry.deletedAt);

  for (const person of people) {
    const balanceMinor = computeBalance(person.openingBalanceMinor, activeEntries, person.id);
    let lastActivity: Date | null = null;
    // Eski borç da bir hareket gibidir; tarihi biliniyorsa son hareket adayıdır.
    const openingDate =
      person.openingBalanceMinor !== 0 ? toDateOrNull(person.openingDate) : null;
    if (openingDate) lastActivity = openingDate;
    for (const entry of activeEntries) {
      const date = activityDate(entry, person.id);
      if (date && (!lastActivity || date.getTime() > lastActivity.getTime())) {
        lastActivity = date;
      }
    }
    const row: DebtRow = { id: person.id, name: person.name, balanceMinor, lastActivity };
    if (balanceMinor > 0) receivables.push(row);
    else if (balanceMinor < 0) payables.push(row);
    else closed.push(row);
  }

  receivables.sort((left, right) => right.balanceMinor - left.balanceMinor || left.name.localeCompare(right.name, 'tr'));
  payables.sort((left, right) => left.balanceMinor - right.balanceMinor || left.name.localeCompare(right.name, 'tr'));
  closed.sort((left, right) => left.name.localeCompare(right.name, 'tr'));

  return {
    receivableMinor: sumMinor(receivables.map((row) => row.balanceMinor)),
    payableMinor: sumMinor(payables.map((row) => -row.balanceMinor)),
    receivables,
    payables,
    closed,
  };
}
