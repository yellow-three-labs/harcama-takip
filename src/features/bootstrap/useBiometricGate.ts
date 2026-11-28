import * as LocalAuthentication from 'expo-local-authentication';
import { useCallback, useEffect, useState } from 'react';

export type GateStatus = 'checking' | 'locked' | 'unlocked';

/** Biyometri yoksa/kayıtlı değilse kilidi atlar; varsa uygulama açılışında doğrular. */
export function useBiometricGate() {
  const [status, setStatus] = useState<GateStatus>('checking');
  const [error, setError] = useState<string | null>(null);

  const authenticate = useCallback(async () => {
    setError(null);
    const result = await LocalAuthentication.authenticateAsync({
      promptMessage: 'Harcama Takip uygulamasını açmak için doğrulayın',
      fallbackLabel: 'PIN kullan',
      disableDeviceFallback: false,
    });
    if (result.success) {
      setStatus('unlocked');
    } else {
      setError(result.error ?? 'Doğrulama başarısız oldu');
    }
  }, []);

  useEffect(() => {
    let active = true;

    void (async () => {
      try {
        const [hasHardware, isEnrolled] = await Promise.all([
          LocalAuthentication.hasHardwareAsync(),
          LocalAuthentication.isEnrolledAsync(),
        ]);
        if (!active) return;

        if (!hasHardware || !isEnrolled) {
          setStatus('unlocked');
          return;
        }

        setStatus('locked');
        await authenticate();
      } catch (cause) {
        if (!active) return;
        setError(cause instanceof Error ? cause.message : 'Biyometrik doğrulama başlatılamadı');
        setStatus('unlocked');
      }
    })();

    return () => {
      active = false;
    };
  }, [authenticate]);

  return { status, error, authenticate };
}
