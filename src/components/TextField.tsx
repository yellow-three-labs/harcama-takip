import { forwardRef, useMemo, useRef } from 'react';
import { View, Text, TextInput } from 'react-native';
import { useTheme } from '@/src/theme';
import { useKeyboardScroll } from './KeyboardAwareScrollView';

type TextFieldRef = React.ComponentRef<typeof TextInput>;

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

export const TextField = forwardRef<TextFieldRef, TextFieldProps>(function TextField({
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
}, ref) {
  const { theme } = useTheme();
  const keyboardScroll = useKeyboardScroll();
  const focused = useRef(false);

  const styles = useMemo(
    () => ({
      container: {
        marginBottom: 12,
      },
      label: {
        fontSize: 13,
        fontWeight: '600' as const,
        color: theme.colors.textMuted as string,
        marginBottom: 4,
      },
      box: {
        flexDirection: 'row' as const,
        alignItems: 'center' as const,
        minHeight: 52,
        paddingHorizontal: 16,
        borderWidth: 1,
        borderRadius: theme.radius.md,
        backgroundColor: theme.colors.surfaceAlt as string,
        borderColor: theme.colors.border as string,
      },
      input: {
        flex: 1,
        paddingVertical: 12,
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
      <View style={[styles.box as any]}>
        <TextInput
          ref={ref}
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
          onFocus={
            keyboardScroll
              ? (event) => {
                  focused.current = true;
                  keyboardScroll.onFocus(event);
                }
              : undefined
          }
          onBlur={() => {
            focused.current = false;
          }}
          onContentSizeChange={
            multiline && keyboardScroll
              ? () => {
                  if (focused.current) keyboardScroll.scrollToCurrentTarget();
                }
              : undefined
          }
        />
        {rightIcon ? <View style={[styles.rightIconContainer as any]}>{rightIcon}</View> : null}
      </View>
    </View>
  );
});
