import { SecurityLevel } from 'expo-local-authentication';

import { shouldSkipGate } from '../shouldSkipGate';

describe('shouldSkipGate', () => {
  it('ayar kapalıyken kilidi atlar', () => {
    expect(shouldSkipGate('false', SecurityLevel.BIOMETRIC_STRONG)).toBe(true);
    expect(shouldSkipGate('false', SecurityLevel.SECRET)).toBe(true);
  });

  it('cihazda kayıtlı doğrulama yoksa (NONE) kilidi atlar', () => {
    expect(shouldSkipGate('true', SecurityLevel.NONE)).toBe(true);
    expect(shouldSkipGate(null, SecurityLevel.NONE)).toBe(true);
  });

  it('yalnız ekran kilidi (PIN/desen/şifre) olsa da kilitler', () => {
    expect(shouldSkipGate('true', SecurityLevel.SECRET)).toBe(false);
    expect(shouldSkipGate(null, SecurityLevel.SECRET)).toBe(false);
  });

  it('zayıf veya güçlü biyometride kilitler', () => {
    expect(shouldSkipGate('true', SecurityLevel.BIOMETRIC_WEAK)).toBe(false);
    expect(shouldSkipGate('true', SecurityLevel.BIOMETRIC_STRONG)).toBe(false);
  });

  it('ayar hiç seçilmemişken varsayılan davranışı korur', () => {
    expect(shouldSkipGate(null, SecurityLevel.BIOMETRIC_WEAK)).toBe(false);
    expect(shouldSkipGate(null, SecurityLevel.BIOMETRIC_STRONG)).toBe(false);
  });
});
