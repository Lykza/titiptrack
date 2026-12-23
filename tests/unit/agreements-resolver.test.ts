import { describe, expect, it } from 'vitest';
import { ValidationError } from '@/lib/errors';
import { resolveEffectiveTerms } from '@/modules/agreements/domain/terms-resolver';
import { normalizeWhatsappNumber } from '@/modules/partners/domain/whatsapp';

describe('agreement terms resolver', () => {
  const baseProduct = {
    defaultSellingPrice: 20_000,
    defaultCommissionBps: 1500, // 15%
  };

  const baseAgreement = {
    id: 'agr-1',
    versionNumber: 1,
    paymentMode: 'PER_RECONCILIATION' as const,
    returnTerms: 'Retur maksimal 7 hari sebelum kedaluwarsa',
    damageResponsibility: 'PRODUCER' as const,
    lossResponsibility: 'PARTNER' as const,
    damageChargeValue: null,
    lossChargeValue: 12_000,
  };

  it('falls back to product defaults and agreement liabilities when no override exists', () => {
    const resolved = resolveEffectiveTerms({
      product: baseProduct,
      agreement: baseAgreement,
      partnerProduct: null,
    });

    expect(resolved.sellingPrice).toBe(20_000);
    expect(resolved.commissionBps).toBe(1500);
    expect(resolved.damageChargeValue).toBe(0);
    expect(resolved.lossChargeValue).toBe(12_000);
    expect(resolved.partnerProductId).toBeNull();
  });

  it('applies partner product overrides without changing producer-borne damage charge from zero', () => {
    const resolved = resolveEffectiveTerms({
      product: baseProduct,
      agreement: baseAgreement,
      partnerProduct: {
        id: 'pp-1',
        sellingPrice: 22_000,
        commissionBps: 2000,
        damageChargeValue: 9_000,
        lossChargeValue: 14_000,
      },
    });

    expect(resolved.sellingPrice).toBe(22_000);
    expect(resolved.commissionBps).toBe(2000);
    expect(resolved.damageChargeValue).toBe(0); // PRODUCER bears damage
    expect(resolved.lossChargeValue).toBe(14_000);
    expect(resolved.partnerProductId).toBe('pp-1');
  });

  it('uses agreed damage charge per unit when partner bears damage liability', () => {
    const resolved = resolveEffectiveTerms({
      product: baseProduct,
      agreement: {
        ...baseAgreement,
        damageResponsibility: 'PARTNER',
        damageChargeValue: 10_000,
      },
    });

    expect(resolved.damageChargeValue).toBe(10_000);
    expect(resolved.damageChargeValue).not.toBe(baseProduct.defaultSellingPrice);
  });

  it('prefers product default damage/loss charge over flat agreement charge, while partner override wins', () => {
    const productWithCharges = {
      ...baseProduct,
      defaultDamageCharge: 11_000,
      defaultLossCharge: 16_000,
    };

    const resolvedFromProduct = resolveEffectiveTerms({
      product: productWithCharges,
      agreement: {
        ...baseAgreement,
        damageResponsibility: 'PARTNER',
        damageChargeValue: null,
        lossResponsibility: 'PARTNER',
        lossChargeValue: 12_000,
      },
    });

    expect(resolvedFromProduct.damageChargeValue).toBe(11_000);
    expect(resolvedFromProduct.lossChargeValue).toBe(16_000);

    const resolvedFromOverride = resolveEffectiveTerms({
      product: productWithCharges,
      agreement: {
        ...baseAgreement,
        damageResponsibility: 'PARTNER',
        damageChargeValue: null,
        lossResponsibility: 'PARTNER',
        lossChargeValue: 12_000,
      },
      partnerProduct: {
        id: 'pp-2',
        sellingPrice: null,
        commissionBps: null,
        damageChargeValue: 13_500,
        lossChargeValue: null,
      },
    });

    expect(resolvedFromOverride.damageChargeValue).toBe(13_500);
    expect(resolvedFromOverride.lossChargeValue).toBe(16_000);
  });
});

describe('whatsapp normalization', () => {
  it('normalizes Indonesian 08xx and +62 numbers to digits-only format', () => {
    expect(normalizeWhatsappNumber('0812-3456-7890')).toBe('6281234567890');
    expect(normalizeWhatsappNumber('+62 812 3456 7890')).toBe('6281234567890');
  });

  it('rejects too-short phone numbers', () => {
    expect(() => normalizeWhatsappNumber('0812')).toThrow(ValidationError);
  });
});
