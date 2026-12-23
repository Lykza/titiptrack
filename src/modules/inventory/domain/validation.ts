import { z } from 'zod';

export const createStockAdjustmentSchema = z
  .object({
    location: z.enum(['PARTNER', 'PRODUCER']),
    direction: z.enum(['INCREASE', 'DECREASE']),
    partnerId: z
      .string()
      .uuid('ID toko mitra tidak valid')
      .nullable()
      .optional()
      .transform((v) => v || null),
    productId: z.string().uuid('ID produk tidak valid'),
    quantity: z
      .number()
      .int('Kuantitas penyesuaian harus bilangan bulat')
      .min(1, 'Kuantitas penyesuaian minimal 1'),
    reason: z
      .string()
      .trim()
      .min(3, 'Alasan penyesuaian minimal 3 karakter')
      .max(500, 'Alasan penyesuaian maksimal 500 karakter'),
    notes: z.string().trim().max(500, 'Catatan maksimal 500 karakter').default(''),
  })
  .superRefine((data, ctx) => {
    if (data.location === 'PARTNER' && !data.partnerId) {
      ctx.addIssue({
        code: 'custom',
        path: ['partnerId'],
        message: 'Pilih toko mitra untuk penyesuaian stok di lokasi mitra.',
      });
    }
  });

export type CreateStockAdjustmentInput = z.infer<typeof createStockAdjustmentSchema>;
