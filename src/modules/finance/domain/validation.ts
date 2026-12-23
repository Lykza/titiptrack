import { z } from 'zod';

const isoDateRegex = /^\d{4}-\d{2}-\d{2}$/;

const optionalIsoDate = z
  .string()
  .trim()
  .optional()
  .nullable()
  .transform((v) => (v && v.length > 0 ? v : null))
  .refine((v) => v === null || isoDateRegex.test(v), 'Format tanggal harus YYYY-MM-DD');

export const invoiceAdjustmentSchema = z.object({
  description: z
    .string()
    .trim()
    .min(2, 'Deskripsi penyesuaian minimal 2 karakter')
    .max(200, 'Deskripsi penyesuaian maksimal 200 karakter'),
  amount: z
    .number()
    .int('Nominal penyesuaian harus bilangan bulat Rupiah')
    .refine((n) => n !== 0, 'Nominal penyesuaian tidak boleh 0'),
});

export const createInvoiceSchema = z
  .object({
    partnerId: z.string().uuid('ID toko mitra tidak valid'),
    billingMode: z.enum(['PER_RECONCILIATION', 'COMBINED']),
    reconciliationIds: z
      .array(z.string().uuid('ID rekonsiliasi tidak valid'))
      .min(1, 'Pilih minimal satu rekonsiliasi final'),
    issueDate: z.string().regex(isoDateRegex, 'Tanggal tagihan wajib format YYYY-MM-DD'),
    dueDate: optionalIsoDate,
    notes: z.string().trim().max(500, 'Catatan maksimal 500 karakter').default(''),
    adjustments: z.array(invoiceAdjustmentSchema).default([]),
    issueImmediately: z.boolean().default(true),
  })
  .superRefine((data, ctx) => {
    if (data.dueDate && data.dueDate < data.issueDate) {
      ctx.addIssue({
        code: 'custom',
        path: ['dueDate'],
        message: 'Tanggal jatuh tempo tidak boleh sebelum tanggal tagihan.',
      });
    }
    const uniqueIds = new Set(data.reconciliationIds);
    if (uniqueIds.size !== data.reconciliationIds.length) {
      ctx.addIssue({
        code: 'custom',
        path: ['reconciliationIds'],
        message: 'Rekonsiliasi duplikat tidak diperbolehkan.',
      });
    }
    if (data.billingMode === 'PER_RECONCILIATION' && data.reconciliationIds.length !== 1) {
      ctx.addIssue({
        code: 'custom',
        path: ['reconciliationIds'],
        message: 'Mode penagihan per rekonsiliasi harus memilih tepat satu rekonsiliasi.',
      });
    }
  });

export const voidInvoiceSchema = z.object({
  reason: z
    .string()
    .trim()
    .min(3, 'Alasan pembatalan tagihan minimal 3 karakter')
    .max(500, 'Alasan pembatalan maksimal 500 karakter'),
});

export const paymentAllocationLineSchema = z.object({
  invoiceId: z.string().uuid('ID tagihan tidak valid'),
  allocatedAmount: z
    .number()
    .int('Nominal alokasi harus bilangan bulat Rupiah')
    .min(1, 'Nominal alokasi minimal Rp 1'),
});

export const createPaymentSchema = z
  .object({
    partnerId: z.string().uuid('ID toko mitra tidak valid'),
    paymentDate: z.string().regex(isoDateRegex, 'Tanggal pembayaran wajib format YYYY-MM-DD'),
    amount: z
      .number()
      .int('Nominal pembayaran harus bilangan bulat Rupiah')
      .min(1, 'Nominal pembayaran minimal Rp 1'),
    paymentMethod: z.enum(['TRANSFER', 'CASH', 'QRIS', 'OTHER']),
    reference: z.string().trim().max(120, 'Referensi pembayaran maksimal 120 karakter').default(''),
    notes: z.string().trim().max(500, 'Catatan maksimal 500 karakter').default(''),
    allocations: z
      .array(paymentAllocationLineSchema)
      .min(1, 'Alokasikan pembayaran ke minimal satu tagihan'),
  })
  .superRefine((data, ctx) => {
    const seen = new Set<string>();
    let totalAllocated = 0;

    data.allocations.forEach((alloc, idx) => {
      if (seen.has(alloc.invoiceId)) {
        ctx.addIssue({
          code: 'custom',
          path: ['allocations', idx, 'invoiceId'],
          message: 'Tagihan duplikat pada alokasi pembayaran.',
        });
      }
      seen.add(alloc.invoiceId);
      totalAllocated += alloc.allocatedAmount;
    });

    if (totalAllocated !== data.amount) {
      ctx.addIssue({
        code: 'custom',
        path: ['allocations'],
        message: `Total alokasi (${totalAllocated}) harus sama dengan nominal pembayaran (${data.amount}).`,
      });
    }
  });

export const reversePaymentSchema = z.object({
  reason: z
    .string()
    .trim()
    .min(3, 'Alasan pembalikan pembayaran minimal 3 karakter')
    .max(500, 'Alasan pembalikan maksimal 500 karakter'),
});

export type CreateInvoiceInput = z.infer<typeof createInvoiceSchema>;
export type VoidInvoiceInput = z.infer<typeof voidInvoiceSchema>;
export type CreatePaymentInput = z.infer<typeof createPaymentSchema>;
export type ReversePaymentInput = z.infer<typeof reversePaymentSchema>;
