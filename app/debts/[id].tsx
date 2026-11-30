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

/** Tarih alanı Drizzle'da Date, yedekten gelen satırda ISO metin olabilir. */
function toDate(value: Date | string): Date {
  return value instanceof Date ? value : new Date(value);
}

export default function KisiDetayEkrani() {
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
      <View style={styles.center}>
        <Text style={styles.message}>Kişi bulunamadı veya Silinenlerʼde.</Text>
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
    <ScrollView contentContainerStyle={styles.container}>
      <View style={styles.statusRow}>
        <View style={styles.statusInfo}>
          <Text style={styles.name}>{person.name}</Text>
          <Text style={[styles.status, balance > 0 ? styles.income : balance < 0 ? styles.expense : styles.neutral]}>
            {status}
          </Text>
          {person.note ? <Text style={styles.note}>{person.note}</Text> : null}
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Kişi seçenekleri"
          hitSlop={8}
          onPress={openMenu}
          style={styles.menuButton}>
          <Ionicons name="ellipsis-vertical" size={20} color="#374151" />
        </Pressable>
      </View>

      <Modal
        transparent
        visible={menuVisible}
        animationType="fade"
        onRequestClose={() => setMenuVisible(false)}>
        <View style={styles.modalRoot}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Kişi seçeneklerini kapat"
            style={StyleSheet.absoluteFill}
            onPress={() => setMenuVisible(false)}
          />
          <View style={styles.menuSheet}>
            <Text style={styles.menuTitle}>Kişi seçenekleri</Text>
            <AppButton title="Düzenle" onPress={handleEdit} />
            <AppButton title="Arşivle" onPress={handleArchive} />
            <AppButton title="Sil" danger onPress={handleDelete} />
            <AppButton title="Vazgeç" onPress={() => setMenuVisible(false)} />
          </View>
        </View>
      </Modal>

      <Text style={styles.section}>Hareket ekle</Text>
      <View style={styles.actions}>
        {debtMoveKinds.map((kind) => (
          <AppButton key={kind} title={debtMoveLabels[kind]} onPress={() => openMove(kind)} />
        ))}
      </View>

      <Text style={styles.section}>Hareket geçmişi</Text>
      {entries.map((entry) => {
        const isIncoming = entry.toAccountId === person.id;
        return (
          <Pressable
            key={entry.id}
            accessibilityRole="button"
            accessibilityLabel={`${transactionTitle(entry, accountNames, new Map(), new Map(), personIds)} işlemini düzenle`}
            onPress={() =>
              router.push({ pathname: '/transaction/[id]', params: { id: entry.id } })
            }
            style={({ pressed }) => [styles.entry, pressed && styles.pressed]}>
            <View style={styles.entryInfo}>
              <Text style={styles.entryTitle}>
                {transactionTitle(entry, accountNames, new Map(), new Map(), personIds)}
              </Text>
              <Text style={styles.date}>
                {format(toDate(entry.date), 'd MMMM yyyy', { locale: tr })}
              </Text>
              {entry.note ? <Text style={styles.note}>{entry.note}</Text> : null}
            </View>
            <Text style={[styles.entryAmount, isIncoming ? styles.income : styles.expense]}>
              {formatTRY(isIncoming ? entry.amountMinor : -entry.amountMinor)}
            </Text>
          </Pressable>
        );
      })}
      {openingBalanceMinor !== 0 ? (
        <View style={styles.entry}>
          <View style={styles.entryInfo}>
            <Text style={styles.entryTitle}>Eski borç</Text>
            {person.openingDate ? (
              <Text style={styles.date}>
                {format(toDate(person.openingDate), 'd MMMM yyyy', { locale: tr })}
              </Text>
            ) : null}
            <Text style={styles.note}>
              {openingBalanceMinor > 0 ? 'Size borçluydu' : 'Borçluydunuz'}
            </Text>
          </View>
          <Text
            style={[
              styles.entryAmount,
              openingBalanceMinor > 0 ? styles.income : styles.expense,
            ]}>
            {formatTRY(Math.abs(openingBalanceMinor))}
          </Text>
        </View>
      ) : null}
      {entries.length === 0 && openingBalanceMinor === 0 ? (
        <Text style={styles.empty}>Henüz hareket yok. Yukarıdaki düğmelerden biriyle ekleyin.</Text>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: 16, gap: 8, backgroundColor: '#ffffff' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  message: { fontSize: 15, color: '#4b5563', textAlign: 'center' },
  statusRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  statusInfo: { flex: 1, gap: 4 },
  menuButton: { padding: 6 },
  modalRoot: {
    flex: 1,
    justifyContent: 'flex-end',
    padding: 16,
    backgroundColor: 'rgba(17, 24, 39, 0.35)',
  },
  menuSheet: {
    gap: 8,
    padding: 16,
    borderRadius: 12,
    backgroundColor: '#ffffff',
  },
  menuTitle: { fontSize: 16, fontWeight: '700', marginBottom: 4 },
  name: { fontSize: 20, fontWeight: '700' },
  status: { fontSize: 15, fontWeight: '600' },
  section: { fontSize: 16, fontWeight: '700', marginTop: 16 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  entry: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#e5e7eb',
  },
  entryInfo: { flex: 1, gap: 2 },
  entryTitle: { fontSize: 15, fontWeight: '600' },
  entryAmount: { fontSize: 15, fontWeight: '700' },
  date: { fontSize: 12, color: '#6b7280' },
  note: { fontSize: 12, color: '#9ca3af' },
  income: { color: '#15803d' },
  expense: { color: '#b91c1c' },
  neutral: { color: '#6b7280' },
  pressed: { opacity: 0.6 },
  empty: { color: '#6b7280', fontStyle: 'italic', marginTop: 8 },
});
