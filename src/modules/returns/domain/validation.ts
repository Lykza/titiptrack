import { z } from 'zod';

export const createReturnRecordSchema = z.object({
  partnerId: z.string().uuid('ID toko mitra tidak valid'),
  productId: z.string().uuid('ID produk tidak valid'),
  quantity: z
    .number()
    .int('Kuantitas retur harus bilangan bulat')
    .min(1, 'Kuantitas retur minimal 1'),
  condition: z
    .string()
    .trim()
    .min(2, 'Kondisi barang retur minimal 2 karakter')
    .max(120, 'Kondisi barang retur maksimal 120 karakter'),
  notes: z.string().trim().max(500, 'Catatan maksimal 500 karakter').default(''),
});

export const receiveReturnSchema = z.object({
  notes: z.string().trim().max(500, 'Catatan penerimaan maksimal 500 karakter').default(''),
});

export const cancelReturnSchema = z.object({
  reason: z
    .string()
    .trim()
    .min(3, 'Alasan pembatalan minimal 3 karakter')
    .max(500, 'Alasan pembatalan maksimal 500 karakter'),
});

export type CreateReturnRecordInput = z.infer<typeof createReturnRecordSchema>;
export type ReceiveReturnInput = z.infer<typeof receiveReturnSchema>;
export type CancelReturnInput = z.infer<typeof cancelReturnSchema>;
