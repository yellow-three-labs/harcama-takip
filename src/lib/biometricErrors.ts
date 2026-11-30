/** Cihazdan gelen ham doğrulama kodunu kullanıcının anlayacağı mesaja çevirir. */
export function biometricErrorMessage(code: string | null | undefined): string {
  switch (code) {
    case 'user_cancel':
      return 'Doğrulama iptal edildi';
    case 'app_cancel':
    case 'system_cancel':
      return 'Doğrulama yarıda kaldı, tekrar deneyin';
    case 'lockout':
      return 'Çok fazla deneme. Biraz sonra tekrar deneyin';
    case 'not_enrolled':
      return 'Cihazda kayıtlı parmak izi, yüz veya ekran kilidi yok';
    default:
      return 'Doğrulama başarısız oldu';
  }
}
