import { Ionicons } from '@expo/vector-icons';
import { useLiveQuery } from 'drizzle-orm/expo-sqlite';
import { isNull } from 'drizzle-orm';
import { format } from 'date-fns';
import { tr } from 'date-fns/locale';
import { useRouter } from 'expo-router';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import AppButton from '@/src/components/AppButton';
import { Card } from '@/src/components/Card';
import { ListRow } from '@/src/components/ListRow';
import { SectionHeader } from '@/src/components/SectionHeader';
import { recurringRules } from '@/src/db/schema';
import { formatTRY } from '@/src/domain/money';
import { useDatabase } from '@/src/features/bootstrap/DatabaseContext';
import { useTheme } from '@/src/theme';

const freqLabel: Record<string, string> = {
  monthly: 'Aylık',
  weekly: 'Haftalık',
  yearly: 'Yıllık',
};

function nextLabel(value: Date | string | null): string {
  if (!value) return '';
  const date = value instanceof Date ? value : new Date(value);
  return format(date, 'd MMM yyyy', { locale: tr });
}

export default function TekrarlayanlarEkrani() {
  const { theme } = useTheme();
  const db = useDatabase();
  const router = useRouter();
  const { data } = useLiveQuery(
    db.select().from(recurringRules).where(isNull(recurringRules.deletedAt)),
    [db],
  );

  const rules = data ?? [];
  const scheduled = rules.filter((r) => r.frequency != null);
  const templates = rules.filter((r) => r.frequency == null);

  return (
    <View style={[styles.screen, { backgroundColor: theme.colors.background }]}>
      <ScrollView contentContainerStyle={styles.container}>
        <AppButton title="Yeni kural / şablon" primary onPress={() => router.push('/recurring/new')} />

        <SectionHeader title="Tekrarlayanlar" />
        <Card>
          {scheduled.length === 0 ? (
            <Text style={[styles.empty, { color: theme.colors.textMuted }]}>Henüz tekrarlayan kural yok.</Text>
          ) : (
            scheduled.map((rule, index) => (
              <ListRow
                key={rule.id}
                left={<Ionicons name="repeat-outline" size={22} color={theme.colors.primary} />}
                title={rule.name}
                subtitle={`${freqLabel[rule.frequency!] ?? rule.frequency}${rule.nextDueDate ? ` · Sonraki ${nextLabel(rule.nextDueDate)}` : ''}${rule.paused ? ' · Duraklatıldı' : ''}`}
                value={
                  <Text style={{ color: theme.colors.text, fontWeight: '600' }}>
                    {rule.amountMinor == null ? 'Değişken' : formatTRY(rule.amountMinor)}
                  </Text>
                }
                onPress={() => router.push({ pathname: '/recurring/[id]', params: { id: rule.id } })}
                last={index === scheduled.length - 1}
              />
            ))
          )}
        </Card>

        <SectionHeader title="Şablonlar" />
        <Card>
          {templates.length === 0 ? (
            <Text style={[styles.empty, { color: theme.colors.textMuted }]}>Henüz şablon yok.</Text>
          ) : (
            templates.map((rule, index) => (
              <ListRow
                key={rule.id}
                left={<Ionicons name="document-text-outline" size={22} color={theme.colors.primary} />}
                title={rule.name}
                subtitle={rule.type === 'income' ? 'Gelir' : rule.type === 'transfer' ? 'Transfer' : 'Gider'}
                value={
                  <Text style={{ color: theme.colors.text, fontWeight: '600' }}>
                    {rule.amountMinor == null ? 'Değişken' : formatTRY(rule.amountMinor)}
                  </Text>
                }
                onPress={() => router.push({ pathname: '/recurring/[id]', params: { id: rule.id } })}
                last={index === templates.length - 1}
              />
            ))
          )}
        </Card>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  container: { padding: 16, gap: 12, paddingBottom: 40 },
  empty: { padding: 16, fontSize: 14, fontStyle: 'italic', textAlign: 'center' },
});
