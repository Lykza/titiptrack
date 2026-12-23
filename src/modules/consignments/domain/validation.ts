import { z } from 'zod';

const isoDateRegex = /^\d{4}-\d{2}-\d{2}$/;

export const consignmentLineSchema = z.object({
  productId: z.string().uuid('ID produk tidak valid'),
  quantity: z
    .number()
    .int('Kuantitas harus bilangan bulat')
    .min(1, 'Kuantitas minimal 1'),
  lineNotes: z.string().trim().max(300, 'Catatan baris maksimal 300 karakter').default(''),
});

export const consignmentFormSchema = z
  .object({
    partnerId: z.string().uuid('ID toko mitra tidak valid'),
    consignmentDate: z
      .string()
      .regex(isoDateRegex, 'Tanggal penitipan wajib format YYYY-MM-DD'),
    notes: z.string().trim().max(500, 'Catatan maksimal 500 karakter').default(''),
    items: z
      .array(consignmentLineSchema)
      .min(1, 'Tambahkan minimal satu produk ke penitipan'),
  })
  .superRefine((data, ctx) => {
    const seen = new Set<string>();
    data.items.forEach((item, index) => {
      if (seen.has(item.productId)) {
        ctx.addIssue({
          code: 'custom',
          path: ['items', index, 'productId'],
          message: 'Produk duplikat dalam satu penitipan; gabungkan kuantitas pada satu baris.',
        });
      }
      seen.add(item.productId);
    });
  });

export const createConsignmentSchema = consignmentFormSchema.extend({
  confirmImmediately: z.boolean().default(false),
});

export const batchConsignmentAllocationSchema = z.object({
  partnerId: z.string().uuid('ID toko mitra tidak valid'),
  quantity: z
    .number()
    .int('Kuantitas harus bilangan bulat')
    .min(1, 'Kuantitas minimal 1'),
  lineNotes: z.string().trim().max(300, 'Catatan baris maksimal 300 karakter').default(''),
});

export const createBatchConsignmentsSchema = z
  .object({
    productId: z.string().uuid('ID produk tidak valid'),
    consignmentDate: z
      .string()
      .regex(isoDateRegex, 'Tanggal penitipan wajib format YYYY-MM-DD'),
    notes: z.string().trim().max(500, 'Catatan maksimal 500 karakter').default(''),
    confirmImmediately: z.boolean().default(false),
    allocations: z
      .array(batchConsignmentAllocationSchema)
      .min(1, 'Pilih minimal satu toko mitra dengan kuantitas minimal 1'),
  })
  .superRefine((data, ctx) => {
    const seen = new Set<string>();
    data.allocations.forEach((alloc, index) => {
      if (seen.has(alloc.partnerId)) {
        ctx.addIssue({
          code: 'custom',
          path: ['allocations', index, 'partnerId'],
          message: 'Toko mitra duplikat dalam satu distribusi massal.',
        });
      }
      seen.add(alloc.partnerId);
    });
  });

export const reverseConsignmentSchema = z.object({
  reason: z
    .string()
    .trim()
    .min(3, 'Alasan pembalikan minimal 3 karakter')
    .max(500, 'Alasan pembalikan maksimal 500 karakter'),
});

export type ConsignmentLineInput = z.infer<typeof consignmentLineSchema>;
export type ConsignmentFormInput = z.infer<typeof consignmentFormSchema>;
export type CreateConsignmentInput = z.infer<typeof createConsignmentSchema>;
export type BatchConsignmentAllocationInput = z.infer<typeof batchConsignmentAllocationSchema>;
export type CreateBatchConsignmentsInput = z.infer<typeof createBatchConsignmentsSchema>;
export type ReverseConsignmentInput = z.infer<typeof reverseConsignmentSchema>;
