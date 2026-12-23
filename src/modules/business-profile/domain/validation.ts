import { z } from 'zod';

function isValidTimeZone(tz: string): boolean {
  try {
    Intl.DateTimeFormat(undefined, { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

export const upsertBusinessProfileSchema = z.object({
  businessName: z
    .string()
    .trim()
    .min(2, 'Nama usaha minimal 2 karakter')
    .max(120, 'Nama usaha maksimal 120 karakter'),
  address: z.string().trim().max(500, 'Alamat maksimal 500 karakter').default(''),
  phone: z.string().trim().max(40, 'Nomor telepon maksimal 40 karakter').default(''),
  timezone: z
    .string()
    .trim()
    .min(1, 'Zona waktu wajib diisi')
    .refine(isValidTimeZone, 'Zona waktu IANA tidak valid (contoh: Asia/Makassar)')
    .default('Asia/Makassar'),
  invoiceFooterNote: z.string().trim().max(500, 'Catatan footer maksimal 500 karakter').default(''),
});

export type UpsertBusinessProfileInput = z.infer<typeof upsertBusinessProfileSchema>;
