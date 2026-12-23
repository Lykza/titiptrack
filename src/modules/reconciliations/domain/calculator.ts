import { ValidationError } from '@/lib/errors';
import { calculateBpsAmount } from '@/lib/money';

export interface ReconciliationCalculationInput {
  availableQuantity: number;
  physicalRemaining: number;
  returnedQuantity: number;
  damagedQuantity: number;
  lostQuantity: number;
  sellingPriceSnapshot: number;
  commissionBpsSnapshot: number;
  damageResponsibility: 'PARTNER' | 'PRODUCER';
  lossResponsibility: 'PARTNER' | 'PRODUCER';
  damageChargeSnapshot: number;
  lossChargeSnapshot: number;
}

export interface ReconciliationCalculationResult {
  soldQuantity: number;
  grossSales: number;
  commissionAmount: number;
  netSales: number;
  damageChargeTotal: number;
  lossChargeTotal: number;
  totalObligation: number;
}

/**
 * Deterministic reconciliation calculator enforcing:
 *   Terjual = Stok Tersedia - Sisa Fisik - Retur - Rusak - Hilang
 * Damage/loss charges apply agreed per-unit values only when responsibility is PARTNER.
 */
export function calculateReconciliationLine(
  input: ReconciliationCalculationInput
): ReconciliationCalculationResult {
  const counts = [
    input.availableQuantity,
    input.physicalRemaining,
    input.returnedQuantity,
    input.damagedQuantity,
    input.lostQuantity,
  ];
  if (counts.some((n) => !Number.isSafeInteger(n) || n < 0)) {
    throw new ValidationError('Seluruh kuantitas rekonsiliasi harus bilangan bulat non-negatif.');
  }

  const nonSold =
    input.physicalRemaining +
    input.returnedQuantity +
    input.damagedQuantity +
    input.lostQuantity;

  if (nonSold > input.availableQuantity) {
    throw new ValidationError(
      `Total sisa fisik, retur, rusak, dan hilang (${nonSold}) melebihi stok tersedia (${input.availableQuantity}).`
    );
  }

  const soldQuantity = input.availableQuantity - nonSold;
  const grossSales = soldQuantity * input.sellingPriceSnapshot;
  const commissionAmount = calculateBpsAmount(grossSales, input.commissionBpsSnapshot);
  const netSales = grossSales - commissionAmount;

  const damageChargeTotal =
    input.damageResponsibility === 'PARTNER'
      ? input.damagedQuantity * input.damageChargeSnapshot
      : 0;
  const lossChargeTotal =
    input.lossResponsibility === 'PARTNER'
      ? input.lostQuantity * input.lossChargeSnapshot
      : 0;

  return {
    soldQuantity,
    grossSales,
    commissionAmount,
    netSales,
    damageChargeTotal,
    lossChargeTotal,
    totalObligation: netSales + damageChargeTotal + lossChargeTotal,
  };
}
