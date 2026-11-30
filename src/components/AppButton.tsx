import { useMemo } from 'react';
import { Pressable, Text } from 'react-native';
import { useTheme } from '@/src/theme';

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
  const { theme } = useTheme();

  const styles = useMemo(
    () => ({
      button: {
        minHeight: 44,
        paddingHorizontal: 16,
        paddingVertical: 10,
        borderRadius: theme.radius.md,
        alignItems: 'center' as const,
        justifyContent: 'center' as const,
        borderWidth: 1,
        backgroundColor: theme.colors.surfaceAlt as string,
        borderColor: theme.colors.border as string,
      },
      label: {
        fontSize: 15,
        fontWeight: '600' as const,
      },
      selected: {
        backgroundColor: theme.colors.primarySoft as string,
        borderColor: theme.colors.primary as string,
      },
      primary: {
        backgroundColor: theme.colors.primary as string,
        borderColor: theme.colors.primary as string,
      },
      danger: {
        backgroundColor: theme.colors.danger as string,
        borderColor: theme.colors.danger as string,
      },
      pressed: { opacity: 0.75 },
      disabled: { opacity: 0.5 },
    }),
    [theme]
  );

  // Yüksek kontrastlı yazı rengi hesapla
  let labelColor = theme.colors.text as string;
  if (primary || danger) {
    labelColor = theme.colors.textOnPrimary as string;
  } else if (selected) {
    labelColor = theme.colors.primary as string;
  }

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
      ] as any}>
      <Text style={[styles.label as any, { color: labelColor as any }]}>{title}</Text>
    </Pressable>
  );
}