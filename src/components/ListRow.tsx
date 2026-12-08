import { useMemo } from 'react';
import { View, Text, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '@/src/theme';

export interface ListRowProps {
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  value?: React.ReactNode;
  left?: React.ReactNode;
  onPress?: () => void;
  onLongPress?: () => void;
  /** Son elemanda alt çizgiyi gizle. Varsayılan false. */
  last?: boolean;
}

export function ListRow({ title, subtitle, value, left, onPress, onLongPress, last = false }: ListRowProps) {
  const { theme } = useTheme();

  const styles = useMemo(
    () => ({
      row: {
        flexDirection: 'row' as const,
        alignItems: 'center' as const,
        justifyContent: 'space-between' as const,
        minHeight: 56,
        paddingHorizontal: 16,
        paddingVertical: 8,
        borderBottomWidth: last ? 0 : 1,
        borderBottomColor: theme.colors.border as string,
      },
      left: {
        flex: 1,
        flexDirection: 'row' as const,
        alignItems: 'center' as const,
        gap: 12,
      },
      titleText: {
        fontSize: 15,
        fontWeight: '600' as const,
        color: theme.colors.text as string,
      },
      subtitleText: {
        fontSize: 12,
        color: theme.colors.textMuted as string,
      },
      subtitleContainer: {
        marginTop: 2,
        gap: 2,
      },
      rightValue: {
        marginLeft: 8,
        flexDirection: 'row' as const,
        alignItems: 'center' as const,
        gap: 8,
      },
    }),
    [theme, last]
  );

  return (
    <TouchableOpacity style={[styles.row as any]} onPress={onPress} onLongPress={onLongPress}>
      <View style={[styles.left as any]}>
        {left}
        <View style={{ flexShrink: 1 }}>
          <Text style={[styles.titleText as any]}>{title}</Text>
          {subtitle ? (
            typeof subtitle === 'string' || typeof subtitle === 'number' ? (
              <Text style={[styles.subtitleText as any]}>{subtitle}</Text>
            ) : (
              <View style={[styles.subtitleContainer as any]}>{subtitle}</View>
            )
          ) : null}
        </View>
      </View>
      {value ? (
        <View style={[styles.rightValue as any]}>{value}</View>
      ) : (
        <Ionicons name="chevron-forward-outline" size={20} color={theme.colors.textMuted} />
      )}
    </TouchableOpacity>
  );
}