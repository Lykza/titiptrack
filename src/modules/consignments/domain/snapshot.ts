import type {
  PartnerAgreementRecord,
  PartnerProductRecord,
  ProductRecord,
} from '@/db/schema';
import { calculateBpsAmount } from '@/lib/money';
import { resolveEffectiveTerms } from '@/modules/agreements/domain/terms-resolver';

export interface ConsignmentAgreementSnapshot {
  agreementId: string;
  agreementVersionNumber: number;
  partnerProductId: string | null;
  paymentMode: 'PER_RECONCILIATION' | 'COMBINED';
  returnTerms: string;
  damageResponsibility: 'PARTNER' | 'PRODUCER';
  lossResponsibility: 'PARTNER' | 'PRODUCER';
  damageChargeValue: number;
  lossChargeValue: number;
  productNameSnapshot: string;
  productSkuSnapshot: string | null;
  productUnitSnapshot: string;
}

export interface ConsignmentItemSnapshotResult {
  sellingPriceSnapshot: number;
  commissionBpsSnapshot: number;
  agreementSnapshot: ConsignmentAgreementSnapshot;
}

export interface ConsignmentLineSummary {
  grossValue: number;
  estimatedCommission: number;
  estimatedNetValue: number;
}

/** Check whether a YYYY-MM-DD transaction date falls inside [effectiveFrom, effectiveUntil]. */
export function isEffectiveOnDate(
  targetDate: string,
  effectiveFrom: string,
  effectiveUntil: string | null
): boolean {
  if (targetDate < effectiveFrom) {
    return false;
  }
  if (effectiveUntil && targetDate > effectiveUntil) {
    return false;
  }
  return true;
}

/**
 * Build an immutable snapshot of product pricing, commission, and partner agreement rules
 * for a consignment line item.
 */
export function buildConsignmentItemSnapshot(params: {
  product: Pick<
    ProductRecord,
    'name' | 'sku' | 'unit' | 'defaultSellingPrice' | 'defaultCommissionBps'
  > &
    Partial<Pick<ProductRecord, 'defaultDamageCharge' | 'defaultLossCharge'>>;
  agreement: Pick<
    PartnerAgreementRecord,
    | 'id'
    | 'versionNumber'
    | 'paymentMode'
    | 'returnTerms'
    | 'damageResponsibility'
    | 'lossResponsibility'
    | 'damageChargeValue'
    | 'lossChargeValue'
  >;
  partnerProduct?: Pick<
    PartnerProductRecord,
    'id' | 'sellingPrice' | 'commissionBps' | 'damageChargeValue' | 'lossChargeValue'
  > | null;
}): ConsignmentItemSnapshotResult {
  const { product, agreement, partnerProduct } = params;
  const resolved = resolveEffectiveTerms({ product, agreement, partnerProduct });

  return {
    sellingPriceSnapshot: resolved.sellingPrice,
    commissionBpsSnapshot: resolved.commissionBps,
    agreementSnapshot: {
      agreementId: resolved.agreementId,
      agreementVersionNumber: resolved.agreementVersionNumber,
      partnerProductId: resolved.partnerProductId,
      paymentMode: resolved.paymentMode,
      returnTerms: resolved.returnTerms,
      damageResponsibility: resolved.damageResponsibility,
      lossResponsibility: resolved.lossResponsibility,
      damageChargeValue: resolved.damageChargeValue,
      lossChargeValue: resolved.lossChargeValue,
      productNameSnapshot: product.name,
      productSkuSnapshot: product.sku,
      productUnitSnapshot: product.unit,
    },
  };
}

/**
 * Compute estimated gross sales, commission, and net receivable if all consigned units sell.
 * Actual payable amounts are finalized later during stock reconciliation.
 */
export function computeConsignmentLineSummary(params: {
  quantity: number;
  sellingPriceSnapshot: number;
  commissionBpsSnapshot: number;
}): ConsignmentLineSummary {
  if (!Number.isSafeInteger(params.quantity) || params.quantity < 0) {
    throw new RangeError('Kuantitas harus berupa integer non-negatif.');
  }
  if (!Number.isSafeInteger(params.sellingPriceSnapshot) || params.sellingPriceSnapshot < 0) {
    throw new RangeError('Harga jual snapshot harus berupa integer non-negatif.');
  }

  const grossValue = params.quantity * params.sellingPriceSnapshot;
  const estimatedCommission = calculateBpsAmount(grossValue, params.commissionBpsSnapshot);
  const estimatedNetValue = grossValue - estimatedCommission;

  return {
    grossValue,
    estimatedCommission,
    estimatedNetValue,
  };
}

export function parseAgreementSnapshot(rawJson: string): ConsignmentAgreementSnapshot {
  return JSON.parse(rawJson) as ConsignmentAgreementSnapshot;
}
