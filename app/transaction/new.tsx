import { isNull } from 'drizzle-orm';
import { useLiveQuery } from 'drizzle-orm/expo-sqlite';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from 'react-native';

import AppButton from '@/src/components/AppButton';
import { confirmPending, getRule } from '@/src/db/repositories/recurring';
import { createTransaction } from '@/src/db/repositories/transactions';
import { recurringRules, type RecurringRule } from '@/src/db/schema';
import { useDatabase } from '@/src/features/bootstrap/DatabaseContext';
import TransactionForm, { type TransactionFormInitial } from '@/src/features/transactions/TransactionForm';
import { toUserMessage } from '@/src/lib/errors';
import { useTheme } from '@/src/theme';

function initialFromRule(rule: RecurringRule, opts?: { date?: Date; emptyAmount?: boolean }): TransactionFormInitial {
  return {
    type: rule.type,
    accountId: rule.accountId,
    toAccountId: rule.toAccountId,
    amountMinor: opts?.emptyAmount ? 0 : (rule.amountMinor ?? 0),
    categoryId: rule.categoryId,
    date: opts?.date ?? rule.nextDueDate ?? new Date(),
    note: rule.note ?? '',
    splits: [],
    installment: null,
    cashbackMinor: null,
  };
}

export default function YeniIslemEkrani() {
  const db = useDatabase();
  const { theme } = useTheme();
  const { ruleId } = useLocalSearchParams<{ ruleId?: string }>();

  const [rule, setRule] = useState<RecurringRule | null>(null);
  const [loadingRule, setLoadingRule] = useState(!!ruleId);
  const [ruleError, setRuleError] = useState<string | null>(null);
  const [formInitial, setFormInitial] = useState<TransactionFormInitial | undefined>(undefined);
  const [formKey, setFormKey] = useState(0);

  const { data: ruleRows } = useLiveQuery(
    db.select().from(recurringRules).where(isNull(recurringRules.deletedAt)),
    [db],
  );
  const templates = (ruleRows ?? []).filter((r) => r.frequency == null);
  const scheduled = (ruleRows ?? []).filter((r) => r.frequency != null);

  useEffect(() => {
    if (!ruleId) return;
    let active = true;
    setLoadingRule(true);
    void getRule(db, ruleId)
      .then((r) => {
        if (!active) return;
        setRule(r);
        if (r) {
          // Bekleyen değişken kural: tarih vade tarihi, tutar boş.
          setFormInitial(initialFromRule(r, { date: r.nextDueDate ?? new Date(), emptyAmount: r.amountMinor == null }));
          setFormKey((k) => k + 1);
        }
      })
      .catch((e: unknown) => {
        if (active) setRuleError(toUserMessage(e));
      })
      .finally(() => {
        if (active) setLoadingRule(false);
      });
    return () => {
      active = false;
    };
  }, [db, ruleId]);

  if (ruleId && loadingRule) {
    return (
      <View style={[styles.center, { backgroundColor: theme.colors.background }]}>
        <ActivityIndicator color={theme.colors.primary} />
      </View>
    );
  }

  if (ruleId && (ruleError || !rule)) {
    return (
      <View style={[styles.center, { backgroundColor: theme.colors.background }]}>
        <Text style={{ color: theme.colors.text }}>{ruleError ?? 'Kural bulunamadı.'}</Text>
      </View>
    );
  }

  const isPendingConfirm = !!ruleId && !!rule && rule.frequency != null && rule.amountMinor == null;

  return (
    <View style={{ flex: 1, backgroundColor: theme.colors.background }}>
      {!ruleId && (templates.length > 0 || scheduled.length > 0) ? (
        <View style={[styles.chipsArea, { backgroundColor: theme.colors.background, borderBottomColor: theme.colors.border }]}>
          <Text style={[styles.chipsTitle, { color: theme.colors.textMuted }]}>Şablondan doldur</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipsRow}>
            {[...templates, ...scheduled].map((r) => (
              <AppButton
                key={r.id}
                title={r.name}
                onPress={() => {
                  setFormInitial(initialFromRule(r, { date: new Date(), emptyAmount: false }));
                  setFormKey((k) => k + 1);
                }}
              />
            ))}
          </ScrollView>
        </View>
      ) : null}

      <TransactionForm
        key={formKey}
        initial={formInitial}
        saveLabel="Kaydet"
        onSave={async (input) => {
          if (isPendingConfirm && rule) {
            await confirmPending(db, rule.id, rule.nextDueDate ?? new Date(), {
              amountMinor: input.amountMinor,
              accountId: input.accountId,
              toAccountId: input.toAccountId ?? null,
              categoryId: input.categoryId ?? null,
              note: input.note ?? null,
              date: (input.date instanceof Date ? input.date : undefined),
            });
          } else {
            await createTransaction(db, input);
          }
          router.back();
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  chipsArea: { paddingHorizontal: 16, paddingTop: 12, paddingBottom: 4, borderBottomWidth: StyleSheet.hairlineWidth, gap: 6 },
  chipsTitle: { fontSize: 12, fontWeight: '600' },
  chipsRow: { gap: 6, paddingVertical: 4 },
});
