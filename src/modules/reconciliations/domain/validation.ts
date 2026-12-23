import { z } from 'zod';

const isoDateRegex = /^\d{4}-\d{2}-\d{2}$/;

export const reconciliationLineSchema = z
  .object({
    productId: z.string().uuid('ID produk tidak valid'),
    physicalRemaining: z.number().int('Sisa fisik harus bilangan bulat').min(0, 'Minimal 0'),
    returnedQuantity: z.number().int('Retur harus bilangan bulat').min(0, 'Minimal 0').default(0),
    damagedQuantity: z.number().int('Rusak harus bilangan bulat').min(0, 'Minimal 0').default(0),
    lostQuantity: z.number().int('Hilang harus bilangan bulat').min(0, 'Minimal 0').default(0),
    returnCondition: z
      .string()
      .trim()
      .max(120, 'Kondisi retur maksimal 120 karakter')
      .default('Baik / Layak Jual'),
    lineNotes: z.string().trim().max(300, 'Catatan baris maksimal 300 karakter').default(''),
  })
  .superRefine((data, ctx) => {
    if (data.returnedQuantity > 0 && data.returnCondition.trim().length < 2) {
      ctx.addIssue({
        code: 'custom',
        path: ['returnCondition'],
        message: 'Isi kondisi barang retur (min. 2 karakter) bila ada kuantitas retur.',
      });
    }
  });

export const reconciliationFormSchema = z
  .object({
    partnerId: z.string().uuid('ID toko mitra tidak valid'),
    periodStart: z.string().regex(isoDateRegex, 'Tanggal mulai periode wajib format YYYY-MM-DD'),
    periodEnd: z.string().regex(isoDateRegex, 'Tanggal akhir periode wajib format YYYY-MM-DD'),
    notes: z.string().trim().max(500, 'Catatan maksimal 500 karakter').default(''),
    items: z
      .array(reconciliationLineSchema)
      .min(1, 'Minimal satu produk harus direkonsiliasi'),
  })
  .superRefine((data, ctx) => {
    if (data.periodEnd < data.periodStart) {
      ctx.addIssue({
        code: 'custom',
        path: ['periodEnd'],
        message: 'Tanggal akhir periode tidak boleh sebelum tanggal mulai.',
      });
    }
    const seen = new Set<string>();
    data.items.forEach((item, index) => {
      if (seen.has(item.productId)) {
        ctx.addIssue({
          code: 'custom',
          path: ['items', index, 'productId'],
          message: 'Produk duplikat dalam satu rekonsiliasi.',
        });
      }
      seen.add(item.productId);
    });
  });

export const createReconciliationSchema = reconciliationFormSchema.extend({
  finalizeImmediately: z.boolean().default(false),
});

export const reverseReconciliationSchema = z.object({
  reason: z
    .string()
    .trim()
    .min(3, 'Alasan pembalikan minimal 3 karakter')
    .max(500, 'Alasan pembalikan maksimal 500 karakter'),
});

export type ReconciliationLineInput = z.infer<typeof reconciliationLineSchema>;
export type ReconciliationFormInput = z.infer<typeof reconciliationFormSchema>;
export type CreateReconciliationInput = z.infer<typeof createReconciliationSchema>;
export type ReverseReconciliationInput = z.infer<typeof reverseReconciliationSchema>;
