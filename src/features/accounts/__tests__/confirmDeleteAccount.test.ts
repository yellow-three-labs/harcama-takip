jest.mock('react-native', () => ({
  Alert: { alert: jest.fn() },
}));

import { Alert } from 'react-native';

import type { AppDatabase } from '../../../db/client';
import { accountDeleteMessage, confirmDeleteAccount } from '../confirmDeleteAccount';

const alertMock = Alert.alert as jest.Mock;

describe('accountDeleteMessage', () => {
  it('işlem yoksa sayı yazmadan açıklama üretir', () => {
    expect(accountDeleteMessage('Deneme', 0, false)).toBe(
      '"Deneme" Silinenler\'e taşınacak. Oradan geri alabilirsiniz.',
    );
  });

  it('işlem varsa sayıyı, transfer varsa ek uyarıyı yazar', () => {
    expect(accountDeleteMessage('Deneme', 3, false)).toBe(
      '"Deneme" ve 3 işlemi Silinenler\'e taşınacak. Oradan geri alabilirsiniz.',
    );
    expect(accountDeleteMessage('Deneme', 1, true)).toBe(
      '"Deneme" ve 1 işlemi Silinenler\'e taşınacak. Oradan geri alabilirsiniz. Diğer hesaplarla yapılan transferler de silinir.',
    );
  });
});

describe('confirmDeleteAccount', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    alertMock.mockClear();
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('Alert.alert(title, message, buttons) imzasıyla, gecikmeli ve 0 işlemde de mesajla açılır', () => {
    confirmDeleteAccount({} as AppDatabase, 'hesap-1', 'Deneme', 0, false);

    // Hesap seçenekleri diyaloğunun kapanması beklenir; iç içe alert Android'de mesajı gizler.
    expect(alertMock).not.toHaveBeenCalled();
    jest.runOnlyPendingTimers();

    expect(alertMock).toHaveBeenCalledWith(
      'Hesabı sil',
      '"Deneme" Silinenler\'e taşınacak. Oradan geri alabilirsiniz.',
      expect.any(Array),
    );
    const buttons = alertMock.mock.calls[0][2];
    expect(buttons).toHaveLength(2);
    expect(buttons[0]).toMatchObject({ text: 'Vazgeç', style: 'cancel' });
    expect(buttons[1]).toMatchObject({ text: 'Sil', style: 'destructive' });
  });
});
