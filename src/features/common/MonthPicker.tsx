import { addMonths, format, parse } from 'date-fns';
import { tr } from 'date-fns/locale';
import { View, Text, StyleSheet } from 'react-native';

import AppButton from '@/src/components/AppButton';
import { useTheme } from '@/src/theme';

type MonthPickerProps = {
  month: string;
  onChange: (month: string) => void;
};

/** YYYY-MM anahtarını ayarlar; Türkçe ay adını gösterir. */
export default function MonthPicker({ month, onChange }: MonthPickerProps) {
  const { theme } = useTheme();
  const current = parse(month, 'yyyy-MM', new Date());

  function shift(amount: number) {
    onChange(format(addMonths(current, amount), 'yyyy-MM'));
  }

  return (
    <View style={styles.row}>
      <AppButton title="‹ Önceki" onPress={() => shift(-1)} />
      <Text style={[styles.label, { color: theme.colors.text }]}>{format(current, 'MMMM yyyy', { locale: tr })}</Text>
      <AppButton title="Sonraki ›" onPress={() => shift(1)} />
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  label: { fontSize: 15, fontWeight: '600', minWidth: 140, textAlign: 'center' },
});