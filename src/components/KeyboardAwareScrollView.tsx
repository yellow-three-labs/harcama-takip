import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  type ReactNode,
  type Ref,
} from 'react';
import {
  Keyboard,
  ScrollView,
  type FocusEvent,
  type ScrollViewInstance,
  type ScrollViewProps,
} from 'react-native';

type ScrollToInput = (event: FocusEvent) => void;

const KeyboardScrollContext = createContext<ScrollToInput | null>(null);

/** Metin alanı odağa geldiğinde kaydırma davranışını verir; yoksa null. */
export function useKeyboardScroll(): ScrollToInput | null {
  return useContext(KeyboardScrollContext);
}

type KeyboardAwareScrollViewProps = ScrollViewProps & {
  /** Ekranın kendi ScrollView referansına ihtiyaç duyduğu yerler için. */
  scrollRef?: Ref<ScrollViewInstance>;
  children?: ReactNode;
};

/**
 * Klavye açıldığında odaklanan alanı görünür alana kaydırır. Android'de klavye
 * penceresi küçültse bile iç içe form alanları kendiliğinden görünür olmayabiliyor;
 * bu bileşen alanın konumunu klavye yüksekliğine göre ölçüp kaydırır.
 */
export default function KeyboardAwareScrollView({
  scrollRef,
  children,
  ...props
}: KeyboardAwareScrollViewProps) {
  const localRef = useRef<ScrollViewInstance>(null);
  const pendingTarget = useRef<NonNullable<FocusEvent['target']> | null>(null);

  const setRef = useCallback(
    (node: ScrollViewInstance | null) => {
      localRef.current = node;
      if (typeof scrollRef === 'function') {
        scrollRef(node);
      } else if (scrollRef) {
        (scrollRef as { current: ScrollViewInstance | null }).current = node;
      }
    },
    [scrollRef],
  );

  const scrollToTarget = useCallback((target: NonNullable<FocusEvent['target']>) => {
    localRef.current?.scrollResponderScrollNativeHandleToKeyboard(target, 100, true);
  }, []);

  useEffect(() => {
    const subscription = Keyboard.addListener('keyboardDidShow', () => {
      const target = pendingTarget.current;
      if (target == null) return;
      pendingTarget.current = null;
      // Klavye yerleşimini takiben ölçüm yapılır.
      requestAnimationFrame(() => scrollToTarget(target));
    });
    return () => subscription.remove();
  }, [scrollToTarget]);

  const handleFocus = useCallback(
    (event: FocusEvent) => {
      const target = event.target;
      if (target == null) return;
      // Alanlar arasında geçerken klavye zaten açık; didShow tekrar tetiklenmez.
      if (Keyboard.metrics()) {
        pendingTarget.current = null;
        requestAnimationFrame(() => scrollToTarget(target));
        return;
      }
      pendingTarget.current = target;
    },
    [scrollToTarget],
  );

  return (
    <KeyboardScrollContext.Provider value={handleFocus}>
      <ScrollView
        ref={setRef}
        keyboardShouldPersistTaps="handled"
        {...props}>
        {children}
      </ScrollView>
    </KeyboardScrollContext.Provider>
  );
}
