import { ZodError } from 'zod';

/** Doğrulama hatalarında ham JSON yerine ilk kullanıcı mesajını gösterir. */
export function toUserMessage(error: unknown): string {
  if (error instanceof ZodError) {
    return error.issues[0]?.message ?? 'Geçersiz giriş';
  }
  if (error instanceof Error) {
    return error.message;
  }
  return String(error);
}
