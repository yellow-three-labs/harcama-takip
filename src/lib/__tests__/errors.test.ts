import { z } from 'zod';

import { toUserMessage } from '../errors';

const hesap = z.object({ name: z.string().min(1, 'Hesap adı zorunludur') });

describe('toUserMessage', () => {
  it('ZodError için ilk issue mesajını döndürür, ham JSON dizisini göstermez', () => {
    const result = hesap.safeParse({ name: '' });
    expect(result.success).toBe(false);
    if (result.success) return;

    const message = toUserMessage(result.error);

    expect(message).toBe('Hesap adı zorunludur');
    expect(message).not.toContain('[');
  });

  it('birden fazla issue varsa ilk mesajı kullanır', () => {
    const schema = z.object({
      name: z.string().min(1, 'Hesap adı zorunludur'),
      type: z.enum(['cash'], { message: 'Geçersiz hesap türü' }),
    });
    const result = schema.safeParse({ name: '', type: 'bogus' });
    expect(result.success).toBe(false);
    if (result.success) return;

    expect(toUserMessage(result.error)).toBe('Hesap adı zorunludur');
  });

  it('normal hatalarda Error mesajını, diğer değerlerde string karşılığını kullanır', () => {
    expect(toUserMessage(new Error('Veritabanı açılamadı'))).toBe('Veritabanı açılamadı');
    expect(toUserMessage('beklenmeyen hata')).toBe('beklenmeyen hata');
    expect(toUserMessage(42)).toBe('42');
  });

  it('issue içermeyen ZodError için genel mesajı kullanır', () => {
    expect(toUserMessage(new z.ZodError([]))).toBe('Geçersiz giriş');
  });
});
