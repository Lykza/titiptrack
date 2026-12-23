import { describe, expect, it } from 'vitest';
import { ValidationError } from '@/lib/errors';
import { calculateReconciliationLine } from '@/modules/reconciliations/domain/calculator';

describe('reconciliation calculator', () => {
  it('computes sold quantity, commission, net sales, and partner-borne charges', () => {
    // Available 20 - Physical 7 - Returned 3 - Damaged 1 - Lost 2 = Sold 7
    const res = calculateReconciliationLine({
      availableQuantity: 20,
      physicalRemaining: 7,
      returnedQuantity: 3,
      damagedQuantity: 1,
      lostQuantity: 2,
      sellingPriceSnapshot: 20_000,
      commissionBpsSnapshot: 1500, // 15%
      damageResponsibility: 'PRODUCER',
      lossResponsibility: 'PARTNER',
      damageChargeSnapshot: 10_000, // ignored because PRODUCER bears damage
      lossChargeSnapshot: 12_000,
    });

    expect(res.soldQuantity).toBe(7);
    expect(res.grossSales).toBe(140_000);
    expect(res.commissionAmount).toBe(21_000);
    expect(res.netSales).toBe(119_000);
    expect(res.damageChargeTotal).toBe(0);
    expect(res.lossChargeTotal).toBe(24_000);
    expect(res.totalObligation).toBe(143_000);
  });

  it('rejects non-sold quantities exceeding available stock', () => {
    expect(() =>
      calculateReconciliationLine({
        availableQuantity: 10,
        physicalRemaining: 6,
        returnedQuantity: 3,
        damagedQuantity: 1,
        lostQuantity: 1,
        sellingPriceSnapshot: 15_000,
        commissionBpsSnapshot: 1000,
        damageResponsibility: 'PRODUCER',
        lossResponsibility: 'PRODUCER',
        damageChargeSnapshot: 0,
        lossChargeSnapshot: 0,
      })
    ).toThrow(ValidationError);
  });
});
