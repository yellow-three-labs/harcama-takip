/**
 * expo-crypto yalnızca cihazda çağrılır. Doğrudan import etmek drizzle-kit'in
 * şemayı Node'da yüklemesini (__DEV__ tanımsız) bozduğu için require geciktirilir.
 */
export function newId(): string {
  const Crypto = require('expo-crypto') as typeof import('expo-crypto');
  return Crypto.randomUUID();
}
