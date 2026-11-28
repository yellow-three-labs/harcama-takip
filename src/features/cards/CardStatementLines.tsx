import { format } from 'date-fns';
import { tr } from 'date-fns/locale';
import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';

import type { CardStatementSummary } from '@/src/domain/cardStatement';
import { formatTRY } from '@/src/domain/money';

type Props = {
  statement: CardStatementSummary;
  style?: StyleProp<ViewStyle>;
};

/** Kart ekstresi satırlarını özet ve hesap ekranlarında aynı etiketlerle gösterir. */
export default function CardStatementLines({ statement, style }: Props) {
  const statementDate = format(statement.currentStatementDate, 'd MMMM', { locale: tr });

  return (
    <View style={[styles.lines, style]}>
      <Text>
        Sonraki ekstre ({statementDate}): {formatTRY(statement.currentPeriodMinor)}
      </Text>
      <Text>Sonraki dönemler: {formatTRY(statement.nextPeriodMinor)}</Text>
      <Text>Kullanılabilir limit: {formatTRY(statement.availableLimitMinor)}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  lines: { gap: 2 },
});
