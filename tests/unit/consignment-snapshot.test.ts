import { describe, expect, it } from 'vitest';
import {
  buildConsignmentItemSnapshot,
  computeConsignmentLineSummary,
  isEffectiveOnDate,
} from '@/modules/consignments/domain/snapshot';
import {
  consignmentFormSchema,
  reverseConsignmentSchema,
} from '@/modules/consignments/domain/validation';

describe('consignment snapshot and validation', () => {
  it('checks effective date boundaries inclusively', () => {
    expect(isEffectiveOnDate('2026-12-16', '2026-12-01', null)).toBe(true);
    expect(isEffectiveOnDate('2026-12-01', '2026-12-01', '2026-12-31')).toBe(true);
    expect(isEffectiveOnDate('2026-12-31', '2026-12-01', '2026-12-31')).toBe(true);
    expect(isEffectiveOnDate('2026-11-30', '2026-12-01', '2026-12-31')).toBe(false);
    expect(isEffectiveOnDate('2027-01-01', '2026-12-01', '2026-12-31')).toBe(false);
  });

  it('builds consignment item snapshot and calculates line totals deterministically', () => {
    const snapshot = buildConsignmentItemSnapshot({
      product: {
        name: 'Keripik Pisang',
        sku: 'KP-01',
        unit: 'pack',
        defaultSellingPrice: 15_000,
        defaultCommissionBps: 1500,
      },
      agreement: {
        id: 'agr-1',
        versionNumber: 2,
        paymentMode: 'COMBINED',
        returnTerms: 'Retur H-3 kadaluarsa',
        damageResponsibility: 'PRODUCER',
        lossResponsibility: 'PARTNER',
        damageChargeValue: null,
        lossChargeValue: 10_000,
      },
      partnerProduct: {
        id: 'pp-1',
        sellingPrice: 18_000,
        commissionBps: 2000,
        damageChargeValue: 5_000,
        lossChargeValue: 12_000,
      },
    });

    expect(snapshot.sellingPriceSnapshot).toBe(18_000);
    expect(snapshot.commissionBpsSnapshot).toBe(2000);
    expect(snapshot.agreementSnapshot.agreementVersionNumber).toBe(2);
    expect(snapshot.agreementSnapshot.damageChargeValue).toBe(0);
    expect(snapshot.agreementSnapshot.lossChargeValue).toBe(12_000);
    expect(snapshot.agreementSnapshot.productNameSnapshot).toBe('Keripik Pisang');

    const summary = computeConsignmentLineSummary({
      quantity: 12,
      sellingPriceSnapshot: snapshot.sellingPriceSnapshot,
      commissionBpsSnapshot: snapshot.commissionBpsSnapshot,
    });
    expect(summary.grossValue).toBe(216_000);
    expect(summary.estimatedCommission).toBe(43_200);
    expect(summary.estimatedNetValue).toBe(172_800);
  });

  it('rejects duplicate product lines, non-integer quantities, and empty reversal reasons', () => {
    const dupResult = consignmentFormSchema.safeParse({
      partnerId: '11111111-1111-4111-8111-111111111111',
      consignmentDate: '2026-12-16',
      notes: '',
      items: [
        {
          productId: '22222222-2222-4222-8222-222222222222',
          quantity: 5,
          lineNotes: '',
        },
        {
          productId: '22222222-2222-4222-8222-222222222222',
          quantity: 3,
          lineNotes: '',
        },
      ],
    });
    expect(dupResult.success).toBe(false);

    const fracResult = consignmentFormSchema.safeParse({
      partnerId: '11111111-1111-4111-8111-111111111111',
      consignmentDate: '2026-12-16',
      notes: '',
      items: [
        {
          productId: '22222222-2222-4222-8222-222222222222',
          quantity: 2.5,
          lineNotes: '',
        },
      ],
    });
    expect(fracResult.success).toBe(false);

    const revResult = reverseConsignmentSchema.safeParse({ reason: 'x' });
    expect(revResult.success).toBe(false);
  });
});
