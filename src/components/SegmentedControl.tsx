import { useMemo } from 'react';
import { View, Text, Pressable } from 'react-native';
import { useTheme } from '@/src/theme';

export interface SegmentedControlProps<T extends string = string> {
  options: T[];
  value: T;
  onChange: (value: T) => void;
  label?: string;
}

export function SegmentedControl<T extends string = string>({
  options,
  value,
  onChange,
  label,
}: SegmentedControlProps<T>) {
  const { theme } = useTheme();

  const styles = useMemo(
    () => ({
      control: {
        marginBottom: 12,
      },
      label: {
        fontSize: 14,
        fontWeight: '600' as const,
        color: theme.colors.text as string,
      },
      segments: {
        flexDirection: 'row' as const,
        backgroundColor: theme.colors.surfaceAlt as string,
        borderRadius: theme.radius.pill,
        overflow: 'hidden',
      },
      segment: {
        flex: 1,
        paddingVertical: 8,
        alignItems: 'center' as const,
      },
      segmentTextSelected: {
        fontSize: 13,
        fontWeight: '600' as const,
        color: theme.colors.primary as string,
      },
      segmentTextUnselected: {
        fontSize: 13,
        fontWeight: '600' as const,
        color: theme.colors.textMuted as string,
      },
    }),
    [theme]
  );

  return (
    <View style={[styles.control as any]}>
      {label && <Text style={[styles.label as any]}>{label}</Text>}
      <View style={[styles.segments as any]}>
        {options.map((option) => (
          <Pressable
            key={option}
            style={[styles.segment as any]}
            onPress={() => onChange(option)}
            accessibilityState={{ selected: value === option }}
          >
            <Text style={[value === option ? styles.segmentTextSelected : styles.segmentTextUnselected] as any}>
              {option}
            </Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}