import { useMemo } from 'react';
import { Text, type TextStyle } from 'react-native';
import { formatTRY } from '@/src/domain/money';
import { useTheme } from '@/src/theme';

export type MoneyTone = 'income' | 'expense' | 'auto' | 'neutral' | 'signed';

export type MoneySize = 'sm' | 'md' | 'lg' | 'display';

export interface MoneyTextProps {
  amountMinor: number;
  tone?: MoneyTone;
  size?: MoneySize;
  style?: TextStyle;
  /** Tutarın önüne eklenecek işaret/önek (ör. "+", "−"). */
  prefix?: string;
}

export function MoneyText({ amountMinor, tone = 'auto', size = 'md', style, prefix }: MoneyTextProps) {
  const { theme } = useTheme();

  const styles = useMemo(
    () => {
      // tone belirle
      let displayTone: 'income' | 'expense' | 'neutral' = 'neutral';
      if (tone === 'auto') {
        displayTone = amountMinor >= 0 ? 'income' : 'expense';
      } else if (tone === 'signed') {
        displayTone = amountMinor >= 0 ? 'neutral' : 'expense';
      } else {
        displayTone = tone;
      }

      const formatted = formatTRY(amountMinor);

      const fontSizes = {
        sm: theme.font.caption,
        md: theme.font.body,
        lg: theme.font.heading,
        display: theme.font.display,
      };

      const fontSize = fontSizes[size];
      const fontWeight = size === 'display' ? '700' : size === 'lg' ? '600' : '400';

      let textColor = theme.colors.text as string;

      if (displayTone === 'income') {
        textColor = theme.colors.income as string;
      } else if (displayTone === 'expense') {
        textColor = theme.colors.expense as string;
      }

      return {
        text: {
          fontSize,
          fontWeight: fontWeight as TextStyle['fontWeight'],
          color: textColor,
          fontVariant: ['tabular-nums'] as any,
        },
        formatted,
      };
    },
    [theme, tone, amountMinor, size]
  );

  const { text: textStyle, formatted } = styles;

  return <Text style={[textStyle as any, style]}>{prefix ?? ''}{formatted}</Text>;
}