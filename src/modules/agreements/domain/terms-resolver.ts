import type {
  PartnerAgreementRecord,
  PartnerProductRecord,
  ProductRecord,
} from '@/db/schema';

export interface ResolvedConsignmentTerms {
  sellingPrice: number;
  commissionBps: number;
  paymentMode: 'PER_RECONCILIATION' | 'COMBINED';
  returnTerms: string;
  damageResponsibility: 'PARTNER' | 'PRODUCER';
  lossResponsibility: 'PARTNER' | 'PRODUCER';
  damageChargeValue: number;
  lossChargeValue: number;
  agreementId: string;
  agreementVersionNumber: number;
  partnerProductId: string | null;
}

/**
 * Resolve effective pricing, commission, and damage/loss liability for a partner + product.
 * Damage/loss charge follows specificity order when PARTNER bears responsibility:
 *   partner_products override -> product default charge -> partner agreement fallback -> 0
 */
export function resolveEffectiveTerms(params: {
  product: Pick<ProductRecord, 'defaultSellingPrice' | 'defaultCommissionBps'> &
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
}): ResolvedConsignmentTerms {
  const { product, agreement, partnerProduct } = params;

  const sellingPrice = partnerProduct?.sellingPrice ?? product.defaultSellingPrice;
  const commissionBps = partnerProduct?.commissionBps ?? product.defaultCommissionBps;

  const damageChargeValue =
    agreement.damageResponsibility === 'PARTNER'
      ? (partnerProduct?.damageChargeValue ??
        product.defaultDamageCharge ??
        agreement.damageChargeValue ??
        0)
      : 0;

  const lossChargeValue =
    agreement.lossResponsibility === 'PARTNER'
      ? (partnerProduct?.lossChargeValue ??
        product.defaultLossCharge ??
        agreement.lossChargeValue ??
        0)
      : 0;

  return {
    sellingPrice,
    commissionBps,
    paymentMode: agreement.paymentMode,
    returnTerms: agreement.returnTerms,
    damageResponsibility: agreement.damageResponsibility,
    lossResponsibility: agreement.lossResponsibility,
    damageChargeValue,
    lossChargeValue,
    agreementId: agreement.id,
    agreementVersionNumber: agreement.versionNumber,
    partnerProductId: partnerProduct?.id ?? null,
  };
}
