import { isValid, parseISO } from 'date-fns';

import { sumMinor } from './money';
import type { TransactionType } from './types';

/** İade edilmiş taksitli alışverişin satın alma işlemi (silinmiş olabilir). */
export interface RefundPurchase {
  id?: string | null;
  type: TransactionType;
  accountId: string;
  amountMinor: number;
  categoryId?: string | null;
  date: Date | string;
  deletedAt?: Date | string | null;
  installmentPlanId?: string | null;
}

/** Taksit planı; `cancelledAt` yalnızca "İade / iptal" modunda doludur. */
export interface RefundPlan {
  id: string;
  cancelledAt?: Date | string | null;
  deletedAt?: Date | string | null;
}

/** Plandaki tek bir kesim kalemi; ters kayıtlar negatif tutarlıdır. */
export interface RefundItem {
  planId: string;
  amountMinor: number;
  interestMinor?: number | null;
  statementDate: Date | string;
  deletedAt?: Date | string | null;
}

/** Rapor ve bakiyeye "gider" gibi giren, ödenmiş taksit satırı. */
export interface RefundedInstallmentEntry {
  type: 'expense';
  accountId: string;
  amountMinor: number;
  date: Date;
  categoryId: string | null;
}

function toDate(value: Date | string, label: string): Date {
  const date = typeof value === 'string' ? parseISO(value) : value;
  if (!(date instanceof Date) || !isValid(date)) {
    throw new TypeError(`Geçersiz ${label}: ${String(value)}`);
  }
  return date;
}

function normalizePlanId(planId: string | null | undefined): string | null {
  return typeof planId === 'string' && planId.trim() !== '' ? planId : null;
}

function normalizeCategoryId(categoryId: string | null | undefined): string | null {
  return typeof categoryId === 'string' && categoryId.trim() !== '' ? categoryId : null;
}

/**
 * İade edilmiş (işlemi silinmiş + planı `cancelledAt` dolu) taksitli
 * alışverişlerin ödenmiş kısmını rapor/bakiye satırlarına çevirir.
 *
 * Plandaki tüm aktif kalemler kesim tarihine göre toplanır: iptal edilen
 * aylardaki pozitif ve negatif ters kayıt birbirini sıfırlar. Böylece yalnızca
 * ödenmiş taksitler (tutar + vade farkı) kalır ve kategori satın almanınkidir.
 */
export function refundedInstallmentEntries(
  purchases: readonly RefundPurchase[],
  plans: readonly RefundPlan[],
  items: readonly RefundItem[],
): RefundedInstallmentEntry[] {
  const planById = new Map(plans.map((plan) => [plan.id, plan]));
  const refundedPurchaseByPlan = new Map<string, RefundPurchase>();

  for (const purchase of purchases) {
    const planId = normalizePlanId(purchase.installmentPlanId);
    if (!planId || !purchase.deletedAt) continue;
    refundedPurchaseByPlan.set(planId, purchase);
  }

  const amountsByPlanAndDate = new Map<string, Map<number, number[]>>();
  for (const item of items) {
    if (item.deletedAt) continue;
    const plan = planById.get(item.planId);
    if (!plan || plan.deletedAt || plan.cancelledAt == null) continue;
    if (!refundedPurchaseByPlan.has(item.planId)) continue;

    const date = toDate(item.statementDate, 'taksit kesim tarihi');
    const byDate = amountsByPlanAndDate.get(item.planId) ?? new Map<number, number[]>();
    const key = date.getTime();
    byDate.set(key, [...(byDate.get(key) ?? []), item.amountMinor + (item.interestMinor ?? 0)]);
    amountsByPlanAndDate.set(item.planId, byDate);
  }

  const rows: RefundedInstallmentEntry[] = [];
  for (const [planId, byDate] of amountsByPlanAndDate) {
    const purchase = refundedPurchaseByPlan.get(planId)!;
    for (const [time, amounts] of byDate) {
      const amountMinor = sumMinor(amounts);
      // İptal edilen ayda pozitif kalem ile ters kayıt birbirini götürür.
      if (amountMinor === 0) continue;
      rows.push({
        type: 'expense',
        accountId: purchase.accountId,
        amountMinor,
        date: new Date(time),
        categoryId: normalizeCategoryId(purchase.categoryId),
      });
    }
  }

  return rows.sort((left, right) => left.date.getTime() - right.date.getTime());
}

/**
 * Kart ekstresine/limite sayılacak planları seçer. Silinmiş satın almanın
 * kalemleri yalnızca iade modunda (plan `cancelledAt` dolu) sayılır; "tamamen
 * sil" modunda plan kalemleri karta hiç yansımaz.
 */
export function activeCardInstallmentPlanIds(
  purchases: readonly RefundPurchase[],
  plans: readonly RefundPlan[],
): Set<string> {
  const hasActivePurchase = new Set<string>();
  const hasDeletedPurchase = new Set<string>();

  for (const purchase of purchases) {
    const planId = normalizePlanId(purchase.installmentPlanId);
    if (!planId) continue;
    if (purchase.deletedAt) hasDeletedPurchase.add(planId);
    else hasActivePurchase.add(planId);
  }

  const result = new Set<string>();
  for (const plan of plans) {
    if (plan.deletedAt) continue;
    const refunded = hasDeletedPurchase.has(plan.id) && plan.cancelledAt != null;
    if (hasActivePurchase.has(plan.id) || refunded) result.add(plan.id);
  }
  return result;
}
