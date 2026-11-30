import { biometricErrorMessage } from '../biometricErrors';

describe('biometricErrorMessage', () => {
  it.each([
    ['user_cancel', 'Doğrulama iptal edildi'],
    ['app_cancel', 'Doğrulama yarıda kaldı, tekrar deneyin'],
    ['system_cancel', 'Doğrulama yarıda kaldı, tekrar deneyin'],
    ['lockout', 'Çok fazla deneme. Biraz sonra tekrar deneyin'],
    ['not_enrolled', 'Cihazda kayıtlı parmak izi, yüz veya ekran kilidi yok'],
  ])('%s kodunu Türkçe mesaja çevirir', (code, message) => {
    expect(biometricErrorMessage(code)).toBe(message);
  });

  it('bilinmeyen ve boş kodlarda genel mesajı gösterir, ham kodu sızdırmaz', () => {
    expect(biometricErrorMessage('bilinmeyen_kod')).toBe('Doğrulama başarısız oldu');
    expect(biometricErrorMessage(null)).toBe('Doğrulama başarısız oldu');
    expect(biometricErrorMessage(undefined)).toBe('Doğrulama başarısız oldu');
    expect(biometricErrorMessage('app_cancel')).not.toContain('app_cancel');
  });
});
