import { describe, expect, it } from 'vitest';
import {
  formatStockLocation,
  formatStockSourceType,
} from '@/modules/inventory/domain/labels';
import { createStockAdjustmentSchema } from '@/modules/inventory/domain/validation';

describe('inventory adjustment validation', () => {
  it('requires partnerId when adjusting PARTNER location', () => {
    const missingPartner = createStockAdjustmentSchema.safeParse({
      location: 'PARTNER',
      direction: 'INCREASE',
      partnerId: null,
      productId: '22222222-2222-4222-8222-222222222222',
      quantity: 5,
      reason: 'Stok awal mitra',
      notes: '',
    });
    expect(missingPartner.success).toBe(false);

    const validPartner = createStockAdjustmentSchema.safeParse({
      location: 'PARTNER',
      direction: 'DECREASE',
      partnerId: '11111111-1111-4111-8111-111111111111',
      productId: '22222222-2222-4222-8222-222222222222',
      quantity: 3,
      reason: 'Koreksi hitung fisik',
      notes: '',
    });
    expect(validPartner.success).toBe(true);
  });

  it('allows PRODUCER adjustment without partnerId and rejects invalid qty or short reason', () => {
    const validProducer = createStockAdjustmentSchema.safeParse({
      location: 'PRODUCER',
      direction: 'INCREASE',
      partnerId: null,
      productId: '22222222-2222-4222-8222-222222222222',
      quantity: 20,
      reason: 'Produksi batch Desember',
      notes: '',
    });
    expect(validProducer.success).toBe(true);

    const zeroQty = createStockAdjustmentSchema.safeParse({
      location: 'PRODUCER',
      direction: 'INCREASE',
      productId: '22222222-2222-4222-8222-222222222222',
      quantity: 0,
      reason: 'Alasan valid',
      notes: '',
    });
    expect(zeroQty.success).toBe(false);

    const shortReason = createStockAdjustmentSchema.safeParse({
      location: 'PRODUCER',
      direction: 'INCREASE',
      productId: '22222222-2222-4222-8222-222222222222',
      quantity: 2,
      reason: 'ok',
      notes: '',
    });
    expect(shortReason.success).toBe(false);
  });
});

describe('inventory ledger label formatters', () => {
  it('formats stock locations and handles null/unknown fallbacks', () => {
    expect(formatStockLocation('PRODUCER')).toBe('Produsen');
    expect(formatStockLocation('PARTNER')).toBe('Toko Mitra');
    expect(formatStockLocation('RETURN_TRANSIT')).toBe('Transit Retur');
    expect(formatStockLocation(null)).toBe('-');
    expect(formatStockLocation(undefined, 'Eksternal')).toBe('Eksternal');
    expect(formatStockLocation('UNKNOWN_LOC')).toBe('UNKNOWN_LOC');
  });

  it('formats stock ledger source types with raw fallback', () => {
    expect(formatStockSourceType('CONSIGNMENT')).toBe('Penitipan');
    expect(formatStockSourceType('CONSIGNMENT_REVERSAL')).toBe('Pembalikan Penitipan');
    expect(formatStockSourceType('RECONCILIATION_SALE')).toBe('Penjualan Rekonsiliasi');
    expect(formatStockSourceType('RETURN_TRANSIT_IN')).toBe('Transit Retur');
    expect(formatStockSourceType('RETURN_RECEIVED')).toBe('Retur Diterima');
    expect(formatStockSourceType('CUSTOM_SOURCE')).toBe('CUSTOM_SOURCE');
  });
});
