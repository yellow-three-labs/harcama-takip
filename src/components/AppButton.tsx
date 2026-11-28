import { Pressable, StyleSheet, Text } from 'react-native';

type AppButtonProps = {
  title: string;
  onPress: () => void;
  /** Seçim düğmelerinde aktif durumu gösterir. */
  selected?: boolean;
  /** Ana eylem düğmesinde birincil görünümü kullanır. */
  primary?: boolean;
  /** Silme gibi yıkıcı eylemlerde kırmızı görünümü kullanır. */
  danger?: boolean;
  disabled?: boolean;
};

export default function AppButton({
  title,
  onPress,
  selected = false,
  primary = false,
  danger = false,
  disabled = false,
}: AppButtonProps) {
  const highlighted = selected || primary || danger;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected, disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        selected && styles.selected,
        primary && styles.primary,
        danger && styles.danger,
        pressed && styles.pressed,
        disabled && styles.disabled,
      ]}>
      <Text style={[styles.label, highlighted && styles.highlightedLabel]}>{title}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    minHeight: 44,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#e5e7eb',
    borderWidth: 1,
    borderColor: '#d1d5db',
  },
  selected: { backgroundColor: '#2563eb', borderColor: '#2563eb' },
  primary: { backgroundColor: '#2563eb', borderColor: '#2563eb' },
  danger: { backgroundColor: '#b91c1c', borderColor: '#b91c1c' },
  pressed: { opacity: 0.75 },
  disabled: { opacity: 0.5 },
  label: { fontSize: 15, fontWeight: '600', color: '#1f2937' },
  highlightedLabel: { color: '#ffffff' },
});
