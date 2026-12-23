import { z } from 'zod';

const optionalSkuSchema = z
  .string()
  .trim()
  .max(64, 'SKU maksimal 64 karakter')
  .optional()
  .transform((val) => (val && val.length > 0 ? val : null));

const optionalChargeSchema = z
  .number({ error: 'Nilai tanggungan harus berupa angka' })
  .int('Nilai tanggungan harus bilangan bulat Rupiah')
  .min(0, 'Nilai tanggungan minimal 0')
  .nullable()
  .optional();

export const productFormSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, 'Nama produk minimal 2 karakter')
    .max(120, 'Nama produk maksimal 120 karakter'),
  sku: optionalSkuSchema,
  defaultSellingPrice: z
    .number({ error: 'Harga jual harus berupa angka' })
    .int('Harga jual harus bilangan bulat Rupiah')
    .min(0, 'Harga jual tidak boleh negatif'),
  defaultCommissionPercent: z
    .number({ error: 'Persentase komisi harus berupa angka' })
    .min(0, 'Komisi minimal 0%')
    .max(100, 'Komisi maksimal 100%'),
  defaultDamageCharge: optionalChargeSchema,
  defaultLossCharge: optionalChargeSchema,
  unit: z
    .string()
    .trim()
    .min(1, 'Satuan wajib diisi')
    .max(30, 'Satuan maksimal 30 karakter')
    .default('pcs'),
});

export const toggleActiveSchema = z.object({
  isActive: z.boolean(),
});

export type ProductFormInput = z.infer<typeof productFormSchema>;
