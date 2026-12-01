import { Ionicons } from '@expo/vector-icons';
import { and, eq, isNull } from 'drizzle-orm';
import { useLiveQuery } from 'drizzle-orm/expo-sqlite';
import { format } from 'date-fns';
import { tr } from 'date-fns/locale';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import {
  Alert,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import AppButton from '@/src/components/AppButton';
import { Card } from '@/src/components/Card';
import { ListRow } from '@/src/components/ListRow';
import { MoneyText } from '@/src/components/MoneyText';
import { archiveAccount } from '@/src/db/repositories/accounts';
import { accounts as accountsTable, transactions as transactionsTable } from '@/src/db/schema';
import { computeBalance } from '@/src/domain/balance';
import {
  debtMoveKinds,
  debtMoveLabels,
  type DebtMoveKind,
} from '@/src/domain/debts';
import { formatTRY } from '@/src/domain/money';
import { confirmDeleteAccount } from '@/src/features/accounts/confirmDeleteAccount';
import { useDatabase } from '@/src/features/bootstrap/DatabaseContext';
import { transactionTitle } from '@/src/features/transactions/transactionTitle';
import { toUserMessage } from '@/src/lib/errors';
import { useTheme } from '@/src/theme';

/** Tarih alanı Drizzle'da Date, yedekten gelen satırda ISO metin olabilir. */
function toDate(value: Date | string): Date {
  return value instanceof Date ? value : new Date(value);
}

export default function KisiDetayEkrani() {
  const { theme } = useTheme();
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const db = useDatabase();
  const [menuVisible, setMenuVisible] = useState(false);

  const { data: personRows } = useLiveQuery(
    db.select().from(accountsTable).where(and(eq(accountsTable.id, id), isNull(accountsTable.deletedAt))),
    [db, id],
  );
  const { data: transactionRows } = useLiveQuery(
    db.select().from(transactionsTable).where(isNull(transactionsTable.deletedAt)),
    [db],
  );
  const { data: allAccounts } = useLiveQuery(
    db.select().from(accountsTable).where(isNull(accountsTable.deletedAt)),
    [db],
  );

  const person = personRows?.[0];
  const entries = useMemo(
    () =>
      (transactionRows ?? [])
        .filter((entry) => entry.accountId === id || entry.toAccountId === id)
        .sort((left, right) => toDate(right.date).getTime() - toDate(left.date).getTime()),
    [transactionRows, id],
  );
  const accountNames = useMemo(
    () => new Map((allAccounts ?? []).map((account) => [account.id, account.name])),
    [allAccounts],
  );
  const personIds = useMemo(
    () => new Set((allAccounts ?? []).filter((account) => account.type === 'person').map((account) => account.id)),
    [allAccounts],
  );

  if (!person) {
    return (
      <View style={[styles.center, { backgroundColor: theme.colors.background }]}>
        <Text style={[styles.message, { color: theme.colors.textMuted }]}>Kişi bulunamadı veya Silinenlerʼde.</Text>
      </View>
    );
  }

  const balance = computeBalance(person.openingBalanceMinor, entries, person.id);
  const openingBalanceMinor = person.openingBalanceMinor;
  const status =
    balance > 0
      ? `${person.name} size ${formatTRY(balance)} borçlu`
      : balance < 0
        ? `${person.name}'e ${formatTRY(-balance)} borçlusunuz`
        : 'Hesaplaşıldı';

  function openMenu() {
    setMenuVisible(true);
  }

  function handleArchive() {
    setMenuVisible(false);
    void archiveAccount(db, person!.id).catch((cause: unknown) =>
      Alert.alert('Arşivlenemedi', toUserMessage(cause)),
    );
  }

  function handleDelete() {
    setMenuVisible(false);
    confirmDeleteAccount(db, person!.id, person!.name, entries.length, true);
  }

  function handleEdit() {
    setMenuVisible(false);
    router.push({ pathname: '/debts/edit', params: { personId: person!.id } });
  }

  function openMove(kind: DebtMoveKind) {
    router.push({ pathname: '/debts/move', params: { personId: person!.id, kind } });
  }

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: theme.colors.background }}
      contentContainerStyle={[styles.container, { backgroundColor: theme.colors.background }]}>
      <Card>
        <View style={styles.statusRow}>
          <View style={styles.statusInfo}>
            <Text style={[styles.name, { color: theme.colors.text }]}>{person.name}</Text>
            <MoneyText amountMinor={balance} tone={balance > 0 ? 'income' : balance < 0 ? 'expense' : 'neutral'} size="lg" />
            {person.note ? <Text style={[styles.note, { color: theme.colors.textMuted }]}>{person.note}</Text> : null}
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Kişi seçenekleri"
            hitSlop={8}
            onPress={openMenu}
            style={styles.menuButton}>
            <Ionicons name="ellipsis-vertical" size={20} color={theme.colors.textMuted} />
          </Pressable>
        </View>
      </Card>

      <Modal
        transparent
        visible={menuVisible}
        animationType="fade"
        onRequestClose={() => setMenuVisible(false)}>
        <View style={[styles.modalRoot, { backgroundColor: theme.colors.overlay }]}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Kişi seçeneklerini kapat"
            style={StyleSheet.absoluteFill}
            onPress={() => setMenuVisible(false)}
          />
          <View style={[styles.menuSheet, { backgroundColor: theme.colors.surface }]}>
            <Text style={[styles.menuTitle, { color: theme.colors.text }]}>Kişi seçenekleri</Text>
            <AppButton title="Düzenle" onPress={handleEdit} />
            <AppButton title="Arşivle" onPress={handleArchive} />
            <AppButton title="Sil" danger onPress={handleDelete} />
            <AppButton title="Vazgeç" onPress={() => setMenuVisible(false)} />
          </View>
        </View>
      </Modal>

      <Text style={[styles.section, { color: theme.colors.text }]}>Hareket ekle</Text>
      <View style={styles.actions}>
        {debtMoveKinds.map((kind) => (
          <AppButton key={kind} title={debtMoveLabels[kind]} onPress={() => openMove(kind)} />
        ))}
      </View>

      <Text style={[styles.section, { color: theme.colors.text }]}>Hareket geçmişi</Text>
      <Card>
        {entries.map((entry, index) => {
          const isIncoming = entry.toAccountId === person.id;
          return (
            <ListRow
              key={entry.id}
              title={transactionTitle(entry, accountNames, new Map(), new Map(), personIds)}
              subtitle={
                <>
                  <Text style={[styles.date, { color: theme.colors.textMuted }]}>{format(toDate(entry.date), 'd MMMM yyyy', { locale: tr })}</Text>
                  {entry.note ? <Text style={[styles.note, { color: theme.colors.textMuted }]}>{entry.note}</Text> : null}
                </>
              }
              value={
                <MoneyText
                  amountMinor={isIncoming ? entry.amountMinor : -entry.amountMinor}
                  tone={isIncoming ? 'income' : 'expense'}
                  size="md"
                />
              }
              onPress={() => router.push({ pathname: '/transaction/[id]', params: { id: entry.id } })}
              last={index === entries.length - 1}
            />
          );
        })}
        {openingBalanceMinor !== 0 ? (
          <ListRow
            title="Eski borç"
            subtitle={
              <>
                {person.openingDate ? (
                  <Text style={[styles.date, { color: theme.colors.textMuted }]}>{format(toDate(person.openingDate), 'd MMMM yyyy', { locale: tr })}</Text>
                ) : null}
                <Text style={[styles.note, { color: theme.colors.textMuted }]}>{openingBalanceMinor > 0 ? 'Size borçluydu' : 'Borçluydunuz'}</Text>
              </>
            }
            value={
              <MoneyText
                amountMinor={Math.abs(openingBalanceMinor)}
                tone={openingBalanceMinor > 0 ? 'income' : 'expense'}
                size="md"
              />
            }
            last={entries.length === 0}
          />
        ) : null}
        {entries.length === 0 && openingBalanceMinor === 0 ? (
          <Text style={[styles.empty, { color: theme.colors.textMuted }]}>Henüz hareket yok. Yukarıdaki düğmelerden biriyle ekleyin.</Text>
        ) : null}
      </Card>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: 16, gap: 16 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  message: { fontSize: 15, textAlign: 'center' },
  statusRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  statusInfo: { flex: 1, gap: 4 },
  menuButton: { padding: 6 },
  modalRoot: {
    flex: 1,
    justifyContent: 'flex-end',
    padding: 16,
  },
  menuSheet: {
    gap: 8,
    padding: 16,
    borderRadius: 12,
  },
  menuTitle: { fontSize: 16, fontWeight: '700', marginBottom: 4 },
  name: { fontSize: 20, fontWeight: '700' },
  section: { fontSize: 16, fontWeight: '700' },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  date: { fontSize: 12 },
  note: { fontSize: 12 },
  empty: { fontStyle: 'italic', marginTop: 8 },
});
