import { StyleSheet, type StyleProp, type ViewStyle } from 'react-native';

/** Klavye açıkken içeriğin altına eklenen nefes payı. */
export const KEYBOARD_CONTENT_PADDING = 24;

function readOwnPaddingBottom(style: StyleProp<ViewStyle>): number {
  const flattened = StyleSheet.flatten(style) ?? {};
  if (typeof flattened.paddingBottom === 'number') return flattened.paddingBottom;
  if (typeof flattened.paddingVertical === 'number') return flattened.paddingVertical;
  if (typeof flattened.padding === 'number') return flattened.padding;
  return 0;
}

/**
 * Klavye açıkken `contentContainerStyle` için kullanılacak `paddingBottom`
 * değerini hesaplar. Çağıranın kendi alt boşluğu korunur; klavye kapalıyken
 * yalnızca o değer döner.
 */
export function resolveKeyboardPaddingBottom(
  contentContainerStyle: StyleProp<ViewStyle>,
  keyboardHeight: number,
): number {
  const ownPaddingBottom = readOwnPaddingBottom(contentContainerStyle);
  if (!(keyboardHeight > 0)) return ownPaddingBottom;
  return ownPaddingBottom + keyboardHeight + KEYBOARD_CONTENT_PADDING;
}
