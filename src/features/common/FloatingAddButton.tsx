import { Ionicons } from '@expo/vector-icons';
import { Pressable, StyleSheet } from 'react-native';
import { useTheme } from '@/src/theme';

type Props = { onPress: () => void; theme?: ReturnType<typeof useTheme>['theme'] };

export default function FloatingAddButton({ onPress, theme }: Props) {
  const { theme: defaultTheme } = useTheme();
  const activeTheme = theme ?? defaultTheme;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="İşlem ekle"
      onPress={onPress}
      style={({ pressed }) => [styles.button(activeTheme), pressed && styles.pressed]}>
      <Ionicons name="add" size={28} color={activeTheme.colors.textOnPrimary} />
    </Pressable>
  );
}

const styles = {
  button: (theme: ReturnType<typeof useTheme>['theme']) => StyleSheet.create({
    button: {
      position: 'absolute',
      right: 20,
      bottom: 20,
      width: 56,
      height: 56,
      borderRadius: 28,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: theme.colors.primary,
      elevation: 4,
      shadowColor: theme.colors.text,
      shadowOpacity: 0.2,
      shadowRadius: 4,
    },
  }).button,
  pressed: StyleSheet.create({
    pressed: { opacity: 0.8 },
  }).pressed,
};
