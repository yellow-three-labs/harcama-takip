import { SecurityLevel } from 'expo-local-authentication';

/**
 * Açılışta uygulama kilidinin atlanıp atlanmayacağını belirler.
 *
 * `enabledSetting`: SecureStore'daki ayar (`'true'`, `'false'` veya hiç seçilmemişse `null`).
 * `enrolledLevel`: cihazda kayıtlı doğrulama seviyesi (yok, PIN/desen şifre, biyometri).
 *
 * Ayar `null` iken (kullanıcı hiç dokunmamış) varsayılan davranış korunur: cihazda
 * kayıtlı bir doğrulama yoksa atla, varsa doğrula. Böylece yalnız PIN/desen/şifre
 * kullanan cihazlarda da kilit çalışır.
 */
export function shouldSkipGate(
  enabledSetting: string | null,
  enrolledLevel: SecurityLevel,
): boolean {
  if (enabledSetting === 'false') return true;
  return enrolledLevel === SecurityLevel.NONE;
}
