import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { Card } from '@/src/components/Card';
import { ListRow } from '@/src/components/ListRow';
import { useTheme } from '@/src/theme';
import { summarizeDebts } from '@/src/domain/debts';
import { useDatabase } from '@/src/features/bootstrap/DatabaseContext';
import { useTrashSummary } from '@/src/features/trash/useTrashSummary';
import { peopleQuery, activeMoneyAccountsQuery } from '@/src/db/repositories/accounts';
import { isNull } from 'drizzle-orm';
import { useLiveQuery } from 'drizzle-orm/expo-sqlite';
import { transactions, installmentItems } from '@/src/db/schema';
import { formatTRY } from '@/src/domain/money';

export default function DahaFazlaEkrani() {
  const { theme } = useTheme();
  const router = useRouter();
  const db = useDatabase();
  const { count: trashCount } = useTrashSummary();

  const { data: peopleRows } = useLiveQuery(peopleQuery(db), [db]);
  const { data: transactionRows } = useLiveQuery(
    db.select().from(transactions).where(isNull(transactions.deletedAt)),
    [db],
  );
  const { data: installmentRows } = useLiveQuery(
    db.select().from(installmentItems).where(isNull(installmentItems.deletedAt)),
    [db],
  );

  const debts = summarizeDebts(peopleRows ?? [], transactionRows ?? []);

  return (
    <View style={[styles.screen, { backgroundColor: theme.colors.background }]}>
      <ScrollView
        style={{ flex: 1, backgroundColor: theme.colors.background }}
        contentContainerStyle={styles.container}>
        <Card>
          <ListRow
            left={<Ionicons name="people-outline" size={24} color={theme.colors.primary} />}
            title="Borçlar"
            subtitle={`Alacak ${formatTRY(debts.receivableMinor)} · Borç ${formatTRY(debts.payableMinor)}`}
            onPress={() => router.push('/debts')}
          />
          <ListRow
            left={<Ionicons name="repeat-outline" size={24} color={theme.colors.primary} />}
            title="Tekrarlayan işlemler ve şablonlar"
            onPress={() => router.push('/recurring')}
          />
          <ListRow
            left={<Ionicons name="pricetags-outline" size={24} color={theme.colors.primary} />}
            title="Kategoriler"
            onPress={() => router.push('/categories')}
          />
          <ListRow
            left={<Ionicons name="trash-outline" size={24} color={theme.colors.primary} />}
            title="Silinenler"
            subtitle={`${trashCount} kayıt`}
            onPress={() => router.push('/trash')}
          />
          <ListRow
            left={<Ionicons name="settings-outline" size={24} color={theme.colors.primary} />}
            title="Ayarlar"
            subtitle="Görünüm, uygulama kilidi, yedekleme"
            onPress={() => router.push('/settings')}
            last
          />
        </Card>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  container: { padding: 16, gap: 16 },
});