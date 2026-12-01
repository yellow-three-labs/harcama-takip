import { useMemo } from 'react';
import { View, Text, TextInput } from 'react-native';
import { useTheme } from '@/src/theme';

export interface TextFieldProps {
  label?: string;
  placeholder?: string;
  value?: string;
  onChangeText?: (text: string) => void;
  disabled?: boolean;
  multiline?: boolean;
  secureTextEntry?: boolean;
  keyboardType?: 'default' | 'number-pad' | 'decimal-pad' | 'numeric' | 'email-address' | 'phone-pad' | 'visible-password';
  rightIcon?: React.ReactNode;
  maxLength?: number;
  autoFocus?: boolean;
  autoCapitalize?: 'none' | 'sentences' | 'words' | 'characters';
  autoCorrect?: boolean;
}

export function TextField({
  label,
  placeholder,
  value,
  onChangeText,
  disabled,
  multiline = false,
  secureTextEntry = false,
  keyboardType,
  rightIcon,
  maxLength,
  autoFocus = false,
  autoCapitalize,
  autoCorrect,
}: TextFieldProps) {
  const { theme } = useTheme();

  const styles = useMemo(
    () => ({
      container: {
        marginBottom: 12,
      },
      label: {
        fontSize: 15,
        fontWeight: '600' as const,
        color: theme.colors.text as string,
      },
      input: {
        height: 52,
        paddingHorizontal: 16,
        borderWidth: 1,
        borderRadius: theme.radius.md,
        backgroundColor: theme.colors.surfaceAlt as string,
        borderColor: theme.colors.border as string,
        fontSize: 15,
        color: theme.colors.text as string,
      },
      rightIconContainer: {
        marginLeft: 8,
      },
    }),
    [theme]
  );

  return (
    <View style={[styles.container as any]}>
      {label && <Text style={[styles.label as any]}>{label}</Text>}
      <TextInput
        style={[styles.input as any]}
        value={value}
        onChangeText={onChangeText}
        editable={!disabled}
        multiline={multiline}
        secureTextEntry={secureTextEntry}
        keyboardType={keyboardType}
        placeholder={placeholder}
        placeholderTextColor={theme.colors.textMuted as string}
        maxLength={maxLength}
        autoFocus={autoFocus}
        autoCapitalize={autoCapitalize}
        autoCorrect={autoCorrect}
      />
      {rightIcon && <View style={[styles.rightIconContainer as any]}>{rightIcon}</View>}
    </View>
  );
}