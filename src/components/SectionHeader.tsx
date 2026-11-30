import { useMemo } from 'react';
import { View, Text, TouchableOpacity } from 'react-native';
import { useTheme } from '@/src/theme';

export interface SectionHeaderProps {
  title: string;
  rightAction?: {
    label: string;
    onPress: () => void;
    accessibleLabel?: string;
  };
}

export function SectionHeader({ title, rightAction }: SectionHeaderProps) {
  const { theme } = useTheme();

  const styles = useMemo(
    () => ({
      container: {
        paddingBottom: 4,
        borderBottomWidth: 1,
        borderBottomColor: theme.colors.border as string,
      },
      title: {
        fontSize: 17,
        fontWeight: '600' as const,
        color: theme.colors.text as string,
      },
      right: {
        flexDirection: 'row' as const,
        alignItems: 'center' as const,
      },
      rightText: {
        fontSize: 14,
        fontWeight: '600' as const,
        color: theme.colors.primary as string,
      },
    }),
    [theme]
  );

  return (
    <View style={[styles.container as any]}>
      <Text style={[styles.title as any]}>{title}</Text>
      {rightAction && (
        <TouchableOpacity onPress={rightAction.onPress} accessibilityLabel={rightAction.accessibleLabel}>
          <Text style={[styles.rightText as any]}>{rightAction.label}</Text>
        </TouchableOpacity>
      )}
    </View>
  );
}