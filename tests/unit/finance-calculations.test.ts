import { describe, expect, it } from 'vitest';
import { ConflictError, ValidationError } from '@/lib/errors';
import {
  computeInvoicePaymentStatus,
  computeInvoiceTotals,
  formatPaymentMethod,
  validatePaymentAllocations,
} from '@/modules/finance/domain/calculations';

describe('finance calculations and allocation rules', () => {
  it('computes invoice subtotal, commission, charges, adjustments, and total', () => {
    const totals = computeInvoiceTotals(
      [
        {
          grossSales: 140_000,
          commissionAmount: 21_000,
          damageChargeTotal: 0,
          lossChargeTotal: 28_000,
        },
        {
          grossSales: 100_000,
          commissionAmount: 15_000,
          damageChargeTotal: 5_000,
          lossChargeTotal: 0,
        },
      ],
      [{ description: 'Potongan promosi', amount: -7_000 }]
    );

    expect(totals.subtotalSales).toBe(240_000);
    expect(totals.commissionTotal).toBe(36_000);
    expect(totals.additionalCharges).toBe(33_000);
    expect(totals.adjustments).toBe(-7_000);
    // (240,000 - 36,000) + 33,000 - 7,000 = 230,000
    expect(totals.totalAmount).toBe(230_000);
  });

  it('rejects negative total invoice amount', () => {
    expect(() =>
      computeInvoiceTotals(
        [
          {
            grossSales: 20_000,
            commissionAmount: 2_000,
            damageChargeTotal: 0,
            lossChargeTotal: 0,
          },
        ],
        [{ description: 'Koreksi berlebih', amount: -25_000 }]
      )
    ).toThrow(ValidationError);
  });

  it('derives invoice payment statuses and enforces allocation boundaries', () => {
    expect(computeInvoicePaymentStatus(100_000, 0)).toBe('ISSUED');
    expect(computeInvoicePaymentStatus(100_000, 40_000)).toBe('PARTIALLY_PAID');
    expect(computeInvoicePaymentStatus(100_000, 100_000)).toBe('PAID');

    expect(() =>
      validatePaymentAllocations(150_000, [
        {
          invoiceId: 'inv-1',
          invoiceNumber: 'INV-202612-0001',
          outstandingAmount: 100_000,
          allocatedAmount: 120_000,
        },
        {
          invoiceId: 'inv-2',
          invoiceNumber: 'INV-202612-0002',
          outstandingAmount: 50_000,
          allocatedAmount: 30_000,
        },
      ])
    ).toThrow(ConflictError);

    expect(() =>
      validatePaymentAllocations(100_000, [
        {
          invoiceId: 'inv-1',
          invoiceNumber: 'INV-202612-0001',
          outstandingAmount: 100_000,
          allocatedAmount: 80_000,
        },
      ])
    ).toThrow(ValidationError);
  });

  it('formats payment methods to localized labels with fallback', () => {
    expect(formatPaymentMethod('TRANSFER')).toBe('Transfer Bank');
    expect(formatPaymentMethod('CASH')).toBe('Tunai');
    expect(formatPaymentMethod('QRIS')).toBe('QRIS');
    expect(formatPaymentMethod('OTHER')).toBe('Lainnya');
    expect(formatPaymentMethod('UNKNOWN_METHOD')).toBe('UNKNOWN_METHOD');
  });
});
