import { z } from 'zod';

export const partnerFormSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, 'Nama toko mitra minimal 2 karakter')
    .max(120, 'Nama toko mitra maksimal 120 karakter'),
  address: z.string().trim().max(500, 'Alamat maksimal 500 karakter').default(''),
  whatsappNumber: z
    .string()
    .trim()
    .min(8, 'Nomor WhatsApp wajib diisi')
    .max(25, 'Nomor WhatsApp terlalu panjang'),
  notes: z.string().trim().max(500, 'Catatan maksimal 500 karakter').default(''),
});

export type PartnerFormInput = z.infer<typeof partnerFormSchema>;
