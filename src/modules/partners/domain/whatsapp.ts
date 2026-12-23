import { ValidationError } from '@/lib/errors';

/**
 * Normalize Indonesian or international WhatsApp numbers to digits-only E.164 (without '+').
 * Converts local '08...' numbers to '628...'.
 */
export function normalizeWhatsappNumber(raw: string): string {
  const digitsOnly = raw.replace(/\D/g, '');
  let normalized = digitsOnly;

  if (normalized.startsWith('0')) {
    normalized = `62${normalized.slice(1)}`;
  }

  if (normalized.length < 9 || normalized.length > 15) {
    throw new ValidationError('Nomor WhatsApp harus berisi 9–15 digit yang valid (contoh: 08123456789).');
  }

  return normalized;
}

export function formatWhatsappDisplay(normalized: string): string {
  return `+${normalized}`;
}
