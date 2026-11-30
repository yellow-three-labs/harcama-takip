import { useMemo } from 'react';
import { Text } from 'react-native';
import { formatTRY } from '@/src/domain/money';
import { useTheme } from '@/src/theme';

export type MoneyTone = 'income' | 'expense' | 'auto' | 'neutral';

export type MoneySize = 'sm' | 'md' | 'lg';

export interface MoneyTextProps {
  amountMinor: number;
  tone?: MoneyTone;
  size?: MoneySize;
}

export function MoneyText({ amountMinor, tone = 'auto', size = 'md' }: MoneyTextProps) {
  const { theme } = useTheme();

  const styles = useMemo(
    () => {
      // tone belirle
      let displayTone: 'income' | 'expense' | 'neutral' = 'neutral';
      if (tone === 'auto') {
        displayTone = amountMinor >= 0 ? 'income' : 'expense';
      } else {
        displayTone = tone;
      }

      const formatted = formatTRY(amountMinor);

      const fontSizes = {
        sm: theme.font.caption,
        md: theme.font.body,
        lg: theme.font.title,
      };

      const fontSize = fontSizes[size];

      let textColor = theme.colors.text as string;
      let bgColor = 'transparent';

      if (displayTone === 'income') {
        textColor = theme.colors.income as string;
        bgColor = theme.colors.incomeSoft as string;
      } else if (displayTone === 'expense') {
        textColor = theme.colors.expense as string;
        bgColor = theme.colors.expenseSoft as string;
      }

      return {
        text: {
          fontSize,
          color: textColor,
          fontVariant: ['tabular-nums'] as any,
        },
        bgColor,
        formatted,
      };
    },
    [theme, tone, amountMinor, size]
  );

  const { text: textStyle, bgColor, formatted } = styles;

  return (
    <Text style={[textStyle as any, bgColor !== 'transparent' && { backgroundColor: bgColor as any, paddingHorizontal: 6, paddingVertical: 2 }]}>
      {formatted}
    </Text>
  );
}