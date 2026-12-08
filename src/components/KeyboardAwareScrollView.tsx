import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
  type Ref,
} from 'react';
import {
  Dimensions,
  findNodeHandle,
  Keyboard,
  ScrollView,
  UIManager,
  type FocusEvent,
  type HostInstance,
  type LayoutChangeEvent,
  type ScrollViewInstance,
  type ScrollViewProps,
} from 'react-native';
import { resolveKeyboardPaddingBottom } from './keyboardPadding';

type ScrollTarget = NonNullable<FocusEvent['target']>;

type KeyboardScroll = {
  /** Metin alanı odağa geldiğinde çağrılır. */
  onFocus: (event: FocusEvent) => void;
  /** Odaktaki alanı (çok satırlı alanda büyüme olduğunda) yeniden görünür alana kaydırır. */
  scrollToCurrentTarget: () => void;
};

const KeyboardScrollContext = createContext<KeyboardScroll | null>(null);

/** Metin alanı odağa geldiğinde kaydırma davranışını verir; yoksa null. */
export function useKeyboardScroll(): KeyboardScroll | null {
  return useContext(KeyboardScrollContext);
}

type KeyboardAwareScrollViewProps = ScrollViewProps & {
  /** Ekranın kendi ScrollView referansına ihtiyaç duyduğu yerler için. */
  scrollRef?: Ref<ScrollViewInstance>;
  children?: ReactNode;
};

type LegacyUIManager = {
  measureLayout: (
    reactTag: number,
    ancestorReactTag: number,
    errorCallback: (error: unknown) => void,
    callback: (left: number, top: number, width: number, height: number) => void,
  ) => void;
};

type MeasurableNode = {
  measureLayout?: (
    relativeTo: HostInstance,
    onSuccess: (left: number, top: number, width: number, height: number) => void,
    onFail?: () => void,
  ) => void;
};

function measureTarget(
  target: ScrollTarget,
  scrollView: ScrollViewInstance,
  onSuccess: (left: number, top: number, width: number, height: number) => void,
): void {
  const measurable = target as unknown as MeasurableNode;
  if (typeof measurable.measureLayout === 'function') {
    measurable.measureLayout(scrollView, onSuccess, () => {});
    return;
  }

  if (typeof target !== 'number') return;
  const ancestor = findNodeHandle(scrollView);
  if (ancestor == null) return;

  const uiManager = UIManager as unknown as LegacyUIManager;
  uiManager.measureLayout(target, ancestor, () => {}, onSuccess);
}

/**
 * Klavye açıldığında içeriğin altına klavye yüksekliği kadar boşluk ekler ve
 * odaklanan alanı görünür alana kaydırır. Android edge-to-edge modunda pencere
 * küçülmediği için bu boşluk olmadan alt alanlar klavyenin altında kalıyor.
 */
export default function KeyboardAwareScrollView({
  scrollRef,
  children,
  contentContainerStyle,
  onLayout,
  ...props
}: KeyboardAwareScrollViewProps) {
  const localRef = useRef<ScrollViewInstance>(null);
  const pendingTarget = useRef<ScrollTarget | null>(null);
  const currentTarget = useRef<ScrollTarget | null>(null);
  const keyboardHeightRef = useRef(Keyboard.metrics()?.height ?? 0);
  const scrollViewHeightRef = useRef(Dimensions.get('window').height);
  const firstFrame = useRef<number | null>(null);
  const secondFrame = useRef<number | null>(null);
  const [keyboardHeight, setKeyboardHeight] = useState(keyboardHeightRef.current);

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

  const fallbackScrollToTarget = useCallback((target: ScrollTarget) => {
    const scrollView = localRef.current;
    if (!scrollView) return;

    measureTarget(target, scrollView, (_left, top, _width, height) => {
      const visibleAboveKeyboard = Math.max(
        0,
        scrollViewHeightRef.current - keyboardHeightRef.current,
      );
      const nextY = Math.max(0, top + height - visibleAboveKeyboard + 120);
      scrollView.scrollTo({ y: nextY, animated: true });
    });
  }, []);

  const scrollToTarget = useCallback(
    (target: ScrollTarget) => {
      const scrollView = localRef.current;
      if (!scrollView) return;

      if (typeof scrollView.scrollResponderScrollNativeHandleToKeyboard !== 'function') {
        fallbackScrollToTarget(target);
        return;
      }

      try {
        scrollView.scrollResponderScrollNativeHandleToKeyboard(target, 120, true);
      } catch {
        fallbackScrollToTarget(target);
      }
    },
    [fallbackScrollToTarget],
  );

  const scheduleScroll = useCallback(
    (target: ScrollTarget) => {
      if (firstFrame.current != null) cancelAnimationFrame(firstFrame.current);
      if (secondFrame.current != null) cancelAnimationFrame(secondFrame.current);

      // Padding önce yerleşsin; kaydırma bir sonraki çerçevede yapılır.
      firstFrame.current = requestAnimationFrame(() => {
        firstFrame.current = null;
        secondFrame.current = requestAnimationFrame(() => {
          secondFrame.current = null;
          scrollToTarget(target);
        });
      });
    },
    [scrollToTarget],
  );

  useEffect(() => {
    const showSubscription = Keyboard.addListener('keyboardDidShow', (event) => {
      keyboardHeightRef.current = event.endCoordinates.height;
      setKeyboardHeight(event.endCoordinates.height);
    });
    const hideSubscription = Keyboard.addListener('keyboardDidHide', () => {
      keyboardHeightRef.current = 0;
      setKeyboardHeight(0);
      pendingTarget.current = null;
      currentTarget.current = null;
    });

    return () => {
      showSubscription.remove();
      hideSubscription.remove();
    };
  }, []);

  useEffect(() => {
    if (keyboardHeight <= 0) return;
    const target = pendingTarget.current;
    if (target == null) return;
    pendingTarget.current = null;
    scheduleScroll(target);
  }, [keyboardHeight, scheduleScroll]);

  useEffect(
    () => () => {
      if (firstFrame.current != null) cancelAnimationFrame(firstFrame.current);
      if (secondFrame.current != null) cancelAnimationFrame(secondFrame.current);
    },
    [],
  );

  const handleFocus = useCallback(
    (event: FocusEvent) => {
      const target = event.target;
      if (target == null) return;
      currentTarget.current = target;
      // Alanlar arasında geçerken klavye zaten açık; didShow tekrar tetiklenmez.
      if (keyboardHeightRef.current > 0) {
        pendingTarget.current = null;
        scheduleScroll(target);
        return;
      }
      pendingTarget.current = target;
    },
    [scheduleScroll],
  );

  const scrollToCurrentTarget = useCallback(() => {
    if (keyboardHeightRef.current <= 0) return;
    const target = currentTarget.current;
    if (target == null) return;
    scheduleScroll(target);
  }, [scheduleScroll]);

  const handleLayout = useCallback(
    (event: LayoutChangeEvent) => {
      scrollViewHeightRef.current = event.nativeEvent.layout.height;
      onLayout?.(event);
    },
    [onLayout],
  );

  const keyboardScroll = useMemo(
    () => ({ onFocus: handleFocus, scrollToCurrentTarget }),
    [handleFocus, scrollToCurrentTarget],
  );

  const resolvedContentContainerStyle = useMemo(
    () => [
      contentContainerStyle,
      {
        paddingBottom: resolveKeyboardPaddingBottom(contentContainerStyle, keyboardHeight),
      },
    ],
    [contentContainerStyle, keyboardHeight],
  );

  return (
    <KeyboardScrollContext.Provider value={keyboardScroll}>
      <ScrollView
        ref={setRef}
        onLayout={handleLayout}
        keyboardShouldPersistTaps="handled"
        {...props}
        contentContainerStyle={resolvedContentContainerStyle}>
        {children}
      </ScrollView>
    </KeyboardScrollContext.Provider>
  );
}
