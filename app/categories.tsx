import { Ionicons } from '@expo/vector-icons';
import { isNull } from 'drizzle-orm';
import { useLiveQuery } from 'drizzle-orm/expo-sqlite';
import { useRouter } from 'expo-router';
import { useState } from 'react';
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
import { listCategories, createCategory, updateCategory, softDeleteCategory } from '@/src/db/repositories/categories';
import { categories as categoriesTable } from '@/src/db/schema';
import { useDatabase } from '@/src/features/bootstrap/DatabaseContext';
import { toUserMessage } from '@/src/lib/errors';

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
  const db = useDatabase();
  const router = useRouter();
  const [kind, setKind] = useState<Kind>('expense');
  const [newCategoryName, setNewCategoryName] = useState('');
  const [newCategoryIcon, setNewCategoryIcon] = useState('');
  const [newCategoryParentId, setNewCategoryParentId] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editIcon, setEditIcon] = useState('');
  const [busy, setBusy] = useState(false);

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

  async function handleAddSubcategory(parent: Category) {
    const name = prompt(`"${parent.name}" için alt kategori adı:`);
    if (!name?.trim()) return;
    setBusy(true);
    try {
      await createCategory(db, {
        name: name.trim(),
        kind,
        parentId: parent.id,
      });
    } catch (cause) {
      Alert.alert('Alt kategori eklenemedi', toUserMessage(cause));
    } finally {
      setBusy(false);
    }
  }

  function showActions(category: Category) {
    const children = getChildren(category.id);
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

  return (
    <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
      {/* Gider/Gelir seçici */}
      <View style={styles.kindSelector}>
        {(['expense', 'income'] as Kind[]).map((k) => (
          <AppButton
            key={k}
            title={KIND_LABELS[k]}
            selected={kind === k}
            onPress={() => {
              setKind(k);
              setEditingId(null);
            }}
          />
        ))}
      </View>

      {/* Yeni kategori formu */}
      <View style={styles.formSection}>
        <Text style={styles.sectionTitle}>Kategori ekle</Text>
        <TextInput
          style={styles.input}
          placeholder="Kategori adı"
          value={newCategoryName}
          onChangeText={setNewCategoryName}
          maxLength={40}
          autoCapitalize="words"
        />
        <TextInput
          style={styles.input}
          placeholder="İkon (emoji) - isteğe bağlı"
          value={newCategoryIcon}
          onChangeText={setNewCategoryIcon}
          maxLength={2}
        />
        {parentCategories.length > 0 && (
          <View style={styles.inputRow}>
            <Text style={styles.inputLabel}>Ana kategori (isteğe bağlı)</Text>
            <TextInput
              style={styles.input}
              placeholder="Yok"
              value={newCategoryParentId ? parentCategories.find(c => c.id === newCategoryParentId)?.name ?? '' : ''}
              editable={false}
              onFocus={() => {
                // Picker yerine Alert ile seçim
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
              }}
            />
          </View>
        )}
        <AppButton title={busy ? 'Ekleniyor...' : 'Kategori ekle'} primary disabled={busy || !newCategoryName.trim()} onPress={handleCreate} />
      </View>

      {/* Kategori listesi */}
      {categories.length === 0 ? (
        <View style={styles.emptyState}>
          <Text style={styles.emptyText}>{KIND_LABELS[kind]} kategorisi yok</Text>
          <Text style={styles.emptyHint}>Yukarıdan ekleyin</Text>
        </View>
      ) : (
        <View style={styles.list}>
          {parentCategories.map((parent) => {
            const children = getChildren(parent.id);
            return (
              <View key={parent.id} style={styles.categoryGroup}>
                <Pressable
                  style={styles.categoryRow}
                  onLongPress={() => showActions(parent)}
                  onPress={() => showActions(parent)}
                  accessibilityLabel={`${parent.icon ?? ''} ${parent.name}`.trim()}>
                  <Text style={styles.categoryIcon}>{parent.icon ?? '📦'}</Text>
                  <Text style={styles.categoryName} numberOfLines={1}>{parent.name}</Text>
                  <Ionicons name="ellipsis-horizontal" size={22} color="#6b7280" />
                </Pressable>
                {editingId === parent.id && (
                  <View style={styles.editForm}>
                    <TextInput
                      style={styles.input}
                      value={editName}
                      onChangeText={setEditName}
                      maxLength={40}
                      autoFocus
                      autoCapitalize="words"
                    />
                    <TextInput
                      style={styles.input}
                      placeholder="İkon (emoji)"
                      value={editIcon}
                      onChangeText={setEditIcon}
                      maxLength={2}
                    />
                    <View style={styles.editActions}>
                      <AppButton title="Vazgeç" onPress={() => setEditingId(null)} />
                      <AppButton title="Kaydet" primary onPress={() => handleUpdate(parent.id)} />
                    </View>
                  </View>
                )}
                {children.length > 0 && (
                  <View style={styles.childrenContainer}>
                    {children.map((child) => (
                      <Pressable
                        key={child.id}
                        style={styles.childRow}
                        onLongPress={() => showActions(child)}
                        onPress={() => showActions(child)}
                        accessibilityLabel={`${child.icon ?? ''} ${child.name}`.trim()}>
                        <Text style={styles.childIndent}>&nbsp;&nbsp;└</Text>
                        <Text style={styles.categoryIcon}>{child.icon ?? '📦'}</Text>
                        <Text style={styles.categoryName} numberOfLines={1}>{child.name}</Text>
                        <Ionicons name="ellipsis-horizontal" size={20} color="#9ca3af" />
                      </Pressable>
                    ))}
                  </View>
                )}
              </View>
            );
          })}
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: 16, paddingBottom: 100, gap: 16, backgroundColor: '#ffffff' },
  kindSelector: { flexDirection: 'row', gap: 8 },
  formSection: { padding: 16, borderRadius: 12, backgroundColor: '#f9fafb', gap: 10 },
  sectionTitle: { fontSize: 18, fontWeight: '700' },
  inputRow: { gap: 6 },
  inputLabel: { fontSize: 14, fontWeight: '600', color: '#374151' },
  input: {
    borderWidth: 1,
    borderColor: '#d1d5db',
    borderRadius: 8,
    padding: 12,
    fontSize: 15,
    backgroundColor: '#ffffff',
  },
  editForm: { marginTop: 8, padding: 12, borderRadius: 8, backgroundColor: '#fef3c7', gap: 8 },
  editActions: { flexDirection: 'row', gap: 8, marginTop: 4 },
  list: { gap: 12 },
  categoryGroup: { gap: 4 },
  categoryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 14,
    borderRadius: 10,
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#e5e7eb',
    gap: 10,
  },
  childRow: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    paddingLeft: 28,
    borderRadius: 10,
    backgroundColor: '#f9fafb',
    borderWidth: 1,
    borderColor: '#e5e7eb',
    gap: 10,
  },
  childIndent: { fontSize: 15, color: '#9ca3af' },
  categoryIcon: { fontSize: 22 },
  categoryName: { flex: 1, fontSize: 16, fontWeight: '600', color: '#1f2937' },
  childrenContainer: { marginTop: 4 },
  emptyState: { alignItems: 'center', paddingVertical: 40, gap: 6 },
  emptyText: { fontSize: 16, fontWeight: '600', color: '#6b7280' },
  emptyHint: { fontSize: 14, color: '#9ca3af' },
});