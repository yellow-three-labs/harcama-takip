import * as LocalAuthentication from 'expo-local-authentication';
import * as SecureStore from 'expo-secure-store';
import { useCallback, useEffect, useReducer, useRef } from 'react';
import { AppState } from 'react-native';

import { createGateState, gateReducer } from './gateReducer';

export type { GateStatus } from './gateReducer';

export const BIOMETRIC_SETTING_KEY = 'harcama-takip.biyometrik-kilit';

const AUTH_OPTIONS = {
  promptMessage: 'Harcama Takip uygulamasını açmak için doğrulayın',
  fallbackLabel: 'PIN kullan',
  disableDeviceFallback: false,
};

/** Biyometri yoksa/kayıtlı değilse kilidi atlar; varsa uygulama açılışında doğrular. */
export function useBiometricGate() {
  const [state, dispatch] = useReducer(
    gateReducer,
    AppState.currentState === 'active',
    createGateState,
  );
  const activeRef = useRef(state.active);
  const lockedRef = useRef(false);
  const attemptRef = useRef(0);
  const inFlightRef = useRef(false);

  const authenticate = useCallback(async () => {
    if (!activeRef.current || inFlightRef.current) return;

    const token = ++attemptRef.current;
    inFlightRef.current = true;
    dispatch({ type: 'AUTH_START' });

    try {
      const result = await LocalAuthentication.authenticateAsync(AUTH_OPTIONS);
      if (token !== attemptRef.current) return;
      if (result.success) dispatch({ type: 'AUTH_SUCCESS' });
      else dispatch({ type: 'AUTH_FAILURE', code: result.error ?? null });
    } catch {
      if (token !== attemptRef.current) return;
      dispatch({ type: 'AUTH_FAILURE', code: null });
    } finally {
      if (token === attemptRef.current) {
        inFlightRef.current = false;
        dispatch({ type: 'AUTH_SETTLED' });
      }
    }
  }, []);

  const retry = useCallback(async () => {
    // İptal edilen isteğin gecikmeli sonucu yeni denemeyi geçersiz kılmasın.
    attemptRef.current += 1;
    inFlightRef.current = false;
    try {
      await LocalAuthentication.cancelAuthenticate();
    } catch {
      // Açık bir doğrulama yoksa zaten yapılacak bir şey yok.
    }
    dispatch({ type: 'AUTH_SETTLED' });
    await authenticate();
  }, [authenticate]);

  useEffect(() => {
    lockedRef.current = state.status === 'locked';
  }, [state.status]);

  useEffect(() => {
    let active = true;

    void (async () => {
      try {
        const [hasHardware, isEnrolled, enabled] = await Promise.all([
          LocalAuthentication.hasHardwareAsync(),
          LocalAuthentication.isEnrolledAsync(),
          SecureStore.getItemAsync(BIOMETRIC_SETTING_KEY),
        ]);
        if (!active) return;

        const skip = enabled === 'false' || !hasHardware || !isEnrolled;
        dispatch({ type: 'READY', skip });
        if (!skip) await authenticate();
      } catch {
        if (!active) return;
        // Cihaz bilgisi alınamazsa kullanıcıyı kilit ekranında bırakma.
        dispatch({ type: 'READY', skip: true });
      }
    })();

    return () => {
      active = false;
    };
  }, [authenticate]);

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (next) => {
      const isActive = next === 'active';
      activeRef.current = isActive;
      dispatch({ type: 'APP_STATE', active: isActive });

      if (!isActive) {
        if (inFlightRef.current) {
          attemptRef.current += 1;
          inFlightRef.current = false;
          void LocalAuthentication.cancelAuthenticate().catch(() => undefined);
          dispatch({ type: 'AUTH_SETTLED' });
        }
        return;
      }

      // Ekran yeniden açıldığında/kilit ekranına dönüldüğünde kendiliğinden dene.
      if (lockedRef.current) void retry();
    });

    return () => {
      subscription.remove();
      attemptRef.current += 1;
      inFlightRef.current = false;
    };
  }, [retry]);

  return {
    status: state.status,
    error: state.error,
    retryable: state.retryable,
    retry,
  };
}
