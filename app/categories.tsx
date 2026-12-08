import { Ionicons } from '@expo/vector-icons';
import { isNull } from 'drizzle-orm';
import { useLiveQuery } from 'drizzle-orm/expo-sqlite';
import { useRef, useState } from 'react';
import {
  Alert,
  Keyboard,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import AppButton from '@/src/components/AppButton';
import { Card } from '@/src/components/Card';
import KeyboardAwareScrollView from '@/src/components/KeyboardAwareScrollView';
import { ListRow } from '@/src/components/ListRow';
import { SegmentedControl } from '@/src/components/SegmentedControl';
import { TextField } from '@/src/components/TextField';
import { createCategory, updateCategory, softDeleteCategory } from '@/src/db/repositories/categories';
import { categories as categoriesTable } from '@/src/db/schema';
import { useDatabase } from '@/src/features/bootstrap/DatabaseContext';
import { toUserMessage } from '@/src/lib/errors';
import { useTheme } from '@/src/theme';

type Category = {
  id: string;
  name: string;
  kind: 'income' | 'expense';
  parentId: string | null;
  icon: string | null;
  color: string | null;
};

type Kind = 'expense' | 'income';

const KIND_LABELS: Record<Kind, string> = {
  expense: 'Gider',
  income: 'Gelir',
};

export default function KategorilerEkrani() {
  const { theme } = useTheme();
  const db = useDatabase();
  const [kind, setKind] = useState<Kind>('expense');
  const [newCategoryName, setNewCategoryName] = useState('');
  const [newCategoryIcon, setNewCategoryIcon] = useState('');
  const [newCategoryParentId, setNewCategoryParentId] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editIcon, setEditIcon] = useState('');
  const [busy, setBusy] = useState(false);
  const scrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const nameFieldRef = useRef<React.ComponentRef<typeof TextInput>>(null);

  const { data: allCategories } = useLiveQuery(
    db.select().from(categoriesTable).where(isNull(categoriesTable.deletedAt)),
    [db],
  );

  const categories = (allCategories ?? [])
    .filter((c) => c.kind === kind)
    .sort((a, b) => a.name.localeCompare(b.name, 'tr'));

  const parentCategories = categories.filter((c) => c.parentId == null);

  function getChildren(parentId: string) {
    return categories.filter((c) => c.parentId === parentId).sort((a, b) =>
      a.name.localeCompare(b.name, 'tr'),
    );
  }

  async function handleCreate() {
    const name = newCategoryName.trim();
    if (!name) return;
    setBusy(true);
    try {
      await createCategory(db, {
        name,
        kind,
        parentId: newCategoryParentId ?? undefined,
        icon: newCategoryIcon.trim() || undefined,
      });
      setNewCategoryName('');
      setNewCategoryIcon('');
      setNewCategoryParentId(null);
      Keyboard.dismiss();
    } catch (cause) {
      Alert.alert('Kategori eklenemedi', toUserMessage(cause));
    } finally {
      setBusy(false);
    }
  }

  function startEdit(category: Category) {
    setEditingId(category.id);
    setEditName(category.name);
    setEditIcon(category.icon ?? '');
    // Düzenleme kartı listenin altında; klavye açılınca görünür olsun.
    setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 0);
  }

  async function handleUpdate(id: string) {
    const name = editName.trim();
    if (!name) return;
    setBusy(true);
    try {
      await updateCategory(db, id, { name, icon: editIcon.trim() || undefined });
      setEditingId(null);
      setEditName('');
      setEditIcon('');
    } catch (cause) {
      Alert.alert('Kategori güncellenemedi', toUserMessage(cause));
    } finally {
      setBusy(false);
    }
  }

  async function handleDelete(category: Category) {
    const children = getChildren(category.id);
    let message = `"${category.name}" silinecek. Bu kategoriyle girilmiş işlemler silinmez, "Kategorisiz" görünür.`;
    if (children.length > 0) {
      message += `\n\n${children.length} alt kategori de silinecek.`;
    }

    Alert.alert(
      'Kategori sil',
      message,
      [
        { text: 'Vazgeç', style: 'cancel' },
        {
          text: 'Sil',
          style: 'destructive',
          onPress: async () => {
            setBusy(true);
            try {
              await softDeleteCategory(db, category.id);
              if (editingId === category.id) setEditingId(null);
            } catch (cause) {
              Alert.alert('Silinemedi', toUserMessage(cause));
            } finally {
              setBusy(false);
            }
          },
        },
      ],
    );
  }

  function handleAddSubcategory(parent: Category) {
    // RN'de prompt yok; mevcut ekleme formunu alt kategori modunda aç.
    setNewCategoryParentId(parent.id);
    setNewCategoryName('');
    setNewCategoryIcon('');
    setEditingId(null);
    setTimeout(() => {
      scrollRef.current?.scrollTo({ y: 0, animated: true });
      nameFieldRef.current?.focus();
    }, 100);
  }

  function showActions(category: Category) {
    const isParent = category.parentId == null;

    const options: Array<{ text: string; onPress?: () => void; style?: 'default' | 'destructive' | 'cancel' }> = [
      { text: 'Düzenle', onPress: () => startEdit(category) },
      { text: 'Sil', style: 'destructive', onPress: () => handleDelete(category) },
      { text: 'Vazgeç', style: 'cancel' },
    ];

    if (isParent) {
      options.splice(1, 0, { text: 'Alt kategori ekle', onPress: () => handleAddSubcategory(category) });
    }

    Alert.alert(category.name, undefined, options);
  }

  const editing = categories.find((category) => category.id === editingId) ?? null;

  function openParentPicker() {
    Alert.alert(
      'Ana kategori seç',
      '',
      [
        { text: 'Yok', onPress: () => setNewCategoryParentId(null) },
        ...parentCategories.map((c) => ({
          text: c.name,
          onPress: () => setNewCategoryParentId(c.id),
        })),
        { text: 'Vazgeç', style: 'cancel' },
      ],
    );
  }

  return (
    <KeyboardAwareScrollView
      scrollRef={scrollRef}
      style={{ flex: 1, backgroundColor: theme.colors.background }}
      contentContainerStyle={[styles.container, { backgroundColor: theme.colors.background }]}
      keyboardShouldPersistTaps="handled">
      <SegmentedControl
        options={[KIND_LABELS.expense, KIND_LABELS.income]}
        value={KIND_LABELS[kind]}
        onChange={(value) => {
          setKind(value === KIND_LABELS.income ? 'income' : 'expense');
          setEditingId(null);
        }}
      />

      <Card>
        <Text style={[styles.sectionTitle, { color: theme.colors.text }]}>Kategori ekle</Text>
        <TextField
          ref={nameFieldRef}
          label="Ad"
          placeholder="Kategori adı"
          value={newCategoryName}
          onChangeText={setNewCategoryName}
          maxLength={40}
          autoCapitalize="words"
        />
        <TextField
          label="İkon (isteğe bağlı)"
          placeholder="Emoji, örn. 🍽️"
          value={newCategoryIcon}
          onChangeText={setNewCategoryIcon}
          maxLength={8}
        />
        {parentCategories.length > 0 ? (
          <>
            <Text style={[styles.label, { color: theme.colors.textMuted }]}>
              Ana kategori (isteğe bağlı)
            </Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Ana kategori seç"
              onPress={openParentPicker}
              style={[
                styles.selectField,
                { borderColor: theme.colors.border, backgroundColor: theme.colors.surfaceAlt },
              ]}>
              <Text
                style={[
                  styles.selectText,
                  { color: newCategoryParentId ? theme.colors.text : theme.colors.textMuted },
                ]}>
                {newCategoryParentId
                  ? parentCategories.find((c) => c.id === newCategoryParentId)?.name ?? 'Yok'
                  : 'Yok'}
              </Text>
              <Ionicons name="chevron-down-outline" size={18} color={theme.colors.textMuted} />
            </Pressable>
          </>
        ) : null}
        <AppButton
          title={busy ? 'Ekleniyor...' : 'Kategori ekle'}
          primary
          disabled={busy || !newCategoryName.trim()}
          onPress={handleCreate}
        />
      </Card>

      {categories.length === 0 ? (
        <View style={styles.emptyState}>
          <Text style={[styles.emptyText, { color: theme.colors.textMuted }]}>
            {KIND_LABELS[kind]} kategorisi yok
          </Text>
          <Text style={[styles.emptyHint, { color: theme.colors.textMuted }]}>Yukarıdan ekleyin</Text>
        </View>
      ) : (
        <Card>
          {parentCategories.map((parent, parentIndex) => {
            const children = getChildren(parent.id);
            const isLastParent = parentIndex === parentCategories.length - 1;
            return (
              <View key={parent.id}>
                <ListRow
                  left={<Text style={styles.categoryIcon}>{parent.icon ?? '📦'}</Text>}
                  title={parent.name}
                  value={
                    <Ionicons
                      name="ellipsis-horizontal"
                      size={20}
                      color={theme.colors.textMuted}
                    />
                  }
                  onPress={() => showActions(parent)}
                  onLongPress={() => showActions(parent)}
                  last={isLastParent && children.length === 0}
                />
                {children.map((child, childIndex) => (
                  <View key={child.id} style={styles.childIndent}>
                    <ListRow
                      left={<Text style={styles.categoryIcon}>{child.icon ?? '📦'}</Text>}
                      title={child.name}
                      value={
                        <Ionicons
                          name="ellipsis-horizontal"
                          size={18}
                          color={theme.colors.textMuted}
                        />
                      }
                      onPress={() => showActions(child)}
                      onLongPress={() => showActions(child)}
                      last={isLastParent && childIndex === children.length - 1}
                    />
                  </View>
                ))}
              </View>
            );
          })}
        </Card>
      )}

      {editing ? (
        <Card>
          <Text style={[styles.sectionTitle, { color: theme.colors.text }]}>
            Düzenle: {editing.name}
          </Text>
          <TextField
            label="Ad"
            value={editName}
            onChangeText={setEditName}
            maxLength={40}
            autoFocus
            autoCapitalize="words"
          />
          <TextField
            label="İkon"
            placeholder="Emoji"
            value={editIcon}
            onChangeText={setEditIcon}
          />
          <View style={styles.editActions}>
            <AppButton title="Vazgeç" onPress={() => setEditingId(null)} />
            <AppButton title="Kaydet" primary onPress={() => void handleUpdate(editing.id)} />
          </View>
        </Card>
      ) : null}
    </KeyboardAwareScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: 16, paddingBottom: 100, gap: 16 },
  sectionTitle: { fontSize: 17, fontWeight: '700' },
  label: { fontSize: 13, marginBottom: -4 },
  selectField: {
    minHeight: 52,
    paddingHorizontal: 16,
    borderWidth: 1,
    borderRadius: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  selectText: { fontSize: 15 },
  editActions: { flexDirection: 'row', gap: 8, marginTop: 4 },
  categoryIcon: { fontSize: 22 },
  childIndent: { paddingLeft: 20 },
  emptyState: { alignItems: 'center', paddingVertical: 40, gap: 6 },
  emptyText: { fontSize: 16, fontWeight: '600' },
  emptyHint: { fontSize: 14 },
});
