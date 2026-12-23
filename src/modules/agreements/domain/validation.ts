import { z } from 'zod';

const isoDateRegex = /^\d{4}-\d{2}-\d{2}$/;

const optionalIsoDate = z
  .string()
  .trim()
  .optional()
  .nullable()
  .transform((v) => (v && v.length > 0 ? v : null))
  .refine((v) => v === null || isoDateRegex.test(v), 'Format tanggal harus YYYY-MM-DD');

export const createAgreementVersionSchema = z
  .object({
    partnerId: z.string().uuid('ID toko mitra tidak valid'),
    effectiveFrom: z.string().regex(isoDateRegex, 'Tanggal mulai berlaku wajib format YYYY-MM-DD'),
    effectiveUntil: optionalIsoDate,
    paymentMode: z.enum(['PER_RECONCILIATION', 'COMBINED']),
    returnTerms: z.string().trim().max(500, 'Ketentuan retur maksimal 500 karakter').default(''),
    damageResponsibility: z.enum(['PARTNER', 'PRODUCER']),
    lossResponsibility: z.enum(['PARTNER', 'PRODUCER']),
    damageChargeValue: z
      .number()
      .int('Nilai tanggungan rusak harus bilangan bulat Rupiah')
      .min(0, 'Nilai tanggungan rusak minimal 0')
      .nullable()
      .optional(),
    lossChargeValue: z
      .number()
      .int('Nilai tanggungan hilang harus bilangan bulat Rupiah')
      .min(0, 'Nilai tanggungan hilang minimal 0')
      .nullable()
      .optional(),
    notes: z.string().trim().max(500, 'Catatan maksimal 500 karakter').default(''),
  })
  .superRefine((data, ctx) => {
    if (data.effectiveUntil && data.effectiveUntil < data.effectiveFrom) {
      ctx.addIssue({
        code: 'custom',
        path: ['effectiveUntil'],
        message: 'Tanggal berakhir tidak boleh sebelum tanggal mulai berlaku',
      });
    }
  });

export const upsertPartnerProductSchema = z
  .object({
    partnerId: z.string().uuid('ID toko mitra tidak valid'),
    productId: z.string().uuid('ID produk tidak valid'),
    sellingPrice: z
      .number()
      .int('Harga jual khusus harus bilangan bulat Rupiah')
      .min(0, 'Harga jual khusus minimal 0')
      .nullable()
      .optional(),
    commissionPercent: z
      .number()
      .min(0, 'Komisi khusus minimal 0%')
      .max(100, 'Komisi khusus maksimal 100%')
      .nullable()
      .optional(),
    damageChargeValue: z
      .number()
      .int('Tanggungan rusak khusus harus bilangan bulat Rupiah')
      .min(0)
      .nullable()
      .optional(),
    lossChargeValue: z
      .number()
      .int('Tanggungan hilang khusus harus bilangan bulat Rupiah')
      .min(0)
      .nullable()
      .optional(),
    effectiveFrom: z.string().regex(isoDateRegex, 'Tanggal mulai berlaku wajib format YYYY-MM-DD'),
    effectiveUntil: optionalIsoDate,
  })
  .superRefine((data, ctx) => {
    if (data.effectiveUntil && data.effectiveUntil < data.effectiveFrom) {
      ctx.addIssue({
        code: 'custom',
        path: ['effectiveUntil'],
        message: 'Tanggal berakhir tidak boleh sebelum tanggal mulai berlaku',
      });
    }
    const hasAnyOverride =
      data.sellingPrice != null ||
      data.commissionPercent != null ||
      data.damageChargeValue != null ||
      data.lossChargeValue != null;
    if (!hasAnyOverride) {
      ctx.addIssue({
        code: 'custom',
        path: ['sellingPrice'],
        message: 'Isi minimal satu ketentuan khusus (harga, komisi, atau tanggungan)',
      });
    }
  });

export type CreateAgreementVersionInput = z.infer<typeof createAgreementVersionSchema>;
export type UpsertPartnerProductInput = z.infer<typeof upsertPartnerProductSchema>;
