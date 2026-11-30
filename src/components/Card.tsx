import { useMemo } from 'react';
import { View, Text } from 'react-native';
import { useTheme } from '@/src/theme';

/**
 * Kart bileşeni.
 * surface zemini, radius.lg, border, iç padding (spacing.lg).
 * style prop'u da destekler.
 */
export interface CardProps {
  children: React.ReactNode;
  style?: any;
}

export function Card({ children, style }: CardProps) {
  const { theme } = useTheme();

  const styles = useMemo(
    () => ({
      card: {
        backgroundColor: theme.colors.surface as string,
        borderWidth: 1,
        borderRadius: theme.radius.lg,
        padding: theme.spacing.lg,
        borderColor: theme.colors.border as string,
      },
    }),
    [theme]
  );

  return <View style={[styles.card as any, style]}>{children}</View>;
}