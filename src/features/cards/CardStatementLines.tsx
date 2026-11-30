import { format } from 'date-fns';
import { tr } from 'date-fns/locale';
import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { useMemo } from 'react';

import type { CardStatementSummary } from '@/src/domain/cardStatement';
import { formatTRY } from '@/src/domain/money';
import { useTheme } from '@/src/theme';

type Props = {
  statement: CardStatementSummary;
  style?: StyleProp<ViewStyle>;
  theme?: ReturnType<typeof useTheme>['theme'];
};

/** Kart ekstresi satırlarını özet ve hesap ekranlarında aynı etiketlerle gösterir. */
export default function CardStatementLines({ statement, style, theme }: Props) {
  const { theme: defaultTheme } = useTheme();
  const activeTheme = theme ?? defaultTheme;
  const statementDate = format(statement.currentStatementDate, 'd MMMM', { locale: tr });

  const styles = useMemo(
    () => ({
      lines: {
        gap: 2,
        paddingTop: 4,
        borderTopWidth: 1,
        borderTopColor: activeTheme.colors.border,
        marginTop: 4,
        paddingHorizontal: 4,
      },
      label: {
        fontSize: 12,
        color: activeTheme.colors.textMuted,
      },
      value: {
        fontSize: 12,
        fontWeight: '600' as const,
        color: activeTheme.colors.text,
      },
      line: {
        flexDirection: 'row' as const,
        justifyContent: 'space-between' as const,
        alignItems: 'center' as const,
      },
    }),
    [activeTheme]
  );

  return (
    <View style={[styles.lines, style]}>
      <View style={styles.line}>
        <Text style={styles.label}>Sonraki ekstre ({statementDate}):</Text>
        <Text style={styles.value}>{formatTRY(statement.currentPeriodMinor)}</Text>
      </View>
      <View style={styles.line}>
        <Text style={styles.label}>Sonraki dönemler:</Text>
        <Text style={styles.value}>{formatTRY(statement.nextPeriodMinor)}</Text>
      </View>
      <View style={styles.line}>
        <Text style={styles.label}>Kullanılabilir limit:</Text>
        <Text style={styles.value}>{formatTRY(statement.availableLimitMinor)}</Text>
      </View>
    </View>
  );
}
