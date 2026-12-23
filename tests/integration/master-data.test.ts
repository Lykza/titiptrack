import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createDatabase, type AppDatabase } from '@/db';
import { runMigrations } from '@/db/migrate';
import { ConflictError, ValidationError } from '@/lib/errors';
import {
  createAgreementVersion,
  deactivatePartnerProductOverride,
  listActivePartnerProductOverrides,
  listAgreements,
  upsertPartnerProductOverride,
} from '@/modules/agreements/application/agreement-service';
import { setupFirstAdmin } from '@/modules/auth/application/auth-service';
import {
  getBusinessProfile,
  removeBusinessLogo,
  saveBusinessLogo,
  upsertBusinessProfile,
} from '@/modules/business-profile/application/business-profile-service';
import {
  createPartner,
  deletePartner,
  getPartnerDetail,
  listPartners,
  setPartnerActive,
  updatePartner,
} from '@/modules/partners/application/partner-service';
import {
  createProduct,
  deleteProduct,
  listProducts,
  setProductActive,
  updateProduct,
} from '@/modules/products/application/product-service';

describe('Phase 2 integration: master data, agreements, and business profile', () => {
  let db: AppDatabase;
  let adminId: string;
  let wsId: string;
  let tmpStorage: string;
  let prevStorageDir: string | undefined;

  beforeEach(async () => {
    db = createDatabase(':memory:');
    await runMigrations(db);
    const admin = await setupFirstAdmin(db, {
      name: 'Admin Master',
      email: 'admin@titiptrack.local',
      password: 'PasswordKuat123!',
    });
    adminId = admin.user.id;
    wsId = admin.user.workspaceId;

    tmpStorage = fs.mkdtempSync(path.join(os.tmpdir(), 'titiptrack-test-logo-'));
    prevStorageDir = process.env.STORAGE_DIR;
    process.env.STORAGE_DIR = tmpStorage;
  });

  afterEach(() => {
    db.$client.close();
    if (prevStorageDir === undefined) {
      delete process.env.STORAGE_DIR;
    } else {
      process.env.STORAGE_DIR = prevStorageDir;
    }
    fs.rmSync(tmpStorage, { recursive: true, force: true });
  });

  it('manages products with SKU uniqueness and non-destructive deactivation', async () => {
    const p1 = await createProduct(db, wsId, adminId, {
      name: 'Keripik Tempe',
      sku: 'KTP-01',
      defaultSellingPrice: 15_000,
      defaultCommissionPercent: 15,
      defaultDamageCharge: 8_000,
      defaultLossCharge: 10_000,
      unit: 'pack',
    });
    expect(p1.defaultCommissionBps).toBe(1500);
    expect(p1.defaultDamageCharge).toBe(8_000);
    expect(p1.defaultLossCharge).toBe(10_000);

    await expect(
      createProduct(db, wsId, adminId, {
        name: 'Duplikat SKU',
        sku: 'KTP-01',
        defaultSellingPrice: 10_000,
        defaultCommissionPercent: 10,
        unit: 'pcs',
      })
    ).rejects.toThrow(ConflictError);

    const updated = await updateProduct(db, wsId, adminId, p1.id, {
      name: 'Keripik Tempe Pedas',
      sku: 'KTP-01',
      defaultSellingPrice: 16_000,
      defaultCommissionPercent: 17.5,
      unit: 'pack',
    });
    expect(updated.defaultSellingPrice).toBe(16_000);
    expect(updated.defaultCommissionBps).toBe(1750);

    await setProductActive(db, wsId, adminId, p1.id, false);
    expect(await listProducts(db, wsId, { status: 'ACTIVE' })).toHaveLength(0);
    expect(await listProducts(db, wsId, { status: 'INACTIVE' })).toHaveLength(1);

    await deleteProduct(db, wsId, adminId, p1.id);
    expect(await listProducts(db, wsId, { status: 'ALL' })).toHaveLength(0);
  });

  it('manages partners, versioned agreements, and partner product overrides', async () => {
    const partner = await createPartner(db, wsId, adminId, {
      name: 'Toko Sumber Rejeki',
      whatsappNumber: '081234567890',
      address: 'Jl. Pettarani 10',
      notes: '',
    });
    expect(partner.whatsappNumber).toBe('6281234567890');

    const updatedPartner = await updatePartner(db, wsId, adminId, partner.id, {
      name: 'Toko Sumber Rejeki Makmur',
      whatsappNumber: '+62 812 3456 7890',
      address: 'Jl. Pettarani 12',
      notes: 'Mitra utama',
    });
    expect(updatedPartner.name).toBe('Toko Sumber Rejeki Makmur');

    const v1 = await createAgreementVersion(db, wsId, adminId, {
      partnerId: partner.id,
      effectiveFrom: '2026-12-01',
      effectiveUntil: null,
      paymentMode: 'PER_RECONCILIATION',
      returnTerms: 'Boleh retur sebelum H-7 kadaluarsa',
      damageResponsibility: 'PRODUCER',
      lossResponsibility: 'PARTNER',
      damageChargeValue: null,
      lossChargeValue: 10_000,
      notes: 'Kesepakatan awal',
    });
    expect(v1.versionNumber).toBe(1);
    expect(v1.status).toBe('ACTIVE');

    // Creating v2 must supersede v1 cleanly while preserving v1 history
    const v2 = await createAgreementVersion(db, wsId, adminId, {
      partnerId: partner.id,
      effectiveFrom: '2026-12-16',
      effectiveUntil: null,
      paymentMode: 'COMBINED',
      returnTerms: 'Retur setiap 2 minggu',
      damageResponsibility: 'PARTNER',
      lossResponsibility: 'PARTNER',
      damageChargeValue: null, // Optional: defer to product default/override
      lossChargeValue: 12_000,
      notes: 'Pembaruan sistem gabungan',
    });
    expect(v2.versionNumber).toBe(2);
    expect(v2.status).toBe('ACTIVE');
    expect(v2.damageChargeValue).toBeNull();

    const detail = await getPartnerDetail(db, wsId, partner.id);
    expect(detail.activeAgreement?.id).toBe(v2.id);
    expect(detail.agreementHistory).toHaveLength(2);
    expect(detail.agreementHistory.find((a) => a.id === v1.id)?.status).toBe('SUPERSEDED');

    const prod = await createProduct(db, wsId, adminId, {
      name: 'Kacang Bawang',
      sku: null,
      defaultSellingPrice: 12_000,
      defaultCommissionPercent: 10,
      unit: 'pcs',
    });

    const ov1 = await upsertPartnerProductOverride(db, wsId, adminId, {
      partnerId: partner.id,
      productId: prod.id,
      sellingPrice: 13_000,
      commissionPercent: 12,
      damageChargeValue: null,
      lossChargeValue: null,
      effectiveFrom: '2026-12-16',
      effectiveUntil: null,
    });

    // Updating override replaces active row without violating unique index
    const ov2 = await upsertPartnerProductOverride(db, wsId, adminId, {
      partnerId: partner.id,
      productId: prod.id,
      sellingPrice: 14_000,
      commissionPercent: 15,
      damageChargeValue: null,
      lossChargeValue: null,
      effectiveFrom: '2026-12-17',
      effectiveUntil: null,
    });
    expect(ov2.id).not.toBe(ov1.id);

    let afterOverride = await getPartnerDetail(db, wsId, partner.id);
    expect(afterOverride.productOverrides).toHaveLength(1);
    expect(afterOverride.productOverrides[0].sellingPrice).toBe(14_000);

    const activeOverrides = await listActivePartnerProductOverrides(db, wsId, {
      partnerId: partner.id,
    });
    expect(activeOverrides).toHaveLength(1);
    expect(activeOverrides[0]?.partnerName).toBe('Toko Sumber Rejeki Makmur');
    expect(activeOverrides[0]?.productName).toBe('Kacang Bawang');

    await deactivatePartnerProductOverride(db, wsId, adminId, ov2.id);
    afterOverride = await getPartnerDetail(db, wsId, partner.id);
    expect(afterOverride.productOverrides).toHaveLength(0);

    // Inactive partner cannot receive a new agreement version
    await setPartnerActive(db, wsId, adminId, partner.id, false);
    await expect(
      createAgreementVersion(db, wsId, adminId, {
        partnerId: partner.id,
        effectiveFrom: '2026-12-20',
        effectiveUntil: null,
        paymentMode: 'PER_RECONCILIATION',
        returnTerms: '',
        damageResponsibility: 'PRODUCER',
        lossResponsibility: 'PRODUCER',
        damageChargeValue: null,
        lossChargeValue: null,
        notes: '',
      })
    ).rejects.toThrow(ValidationError);

    expect(await listPartners(db, wsId, { search: 'Sumber' })).toHaveLength(1);
    expect(await listAgreements(db, wsId, { partnerId: partner.id, activeOnly: true })).toHaveLength(1);

    // Partner/product with existing references cannot be deleted
    await expect(deletePartner(db, wsId, adminId, partner.id)).rejects.toThrow(ConflictError);
    await expect(deleteProduct(db, wsId, adminId, prod.id)).rejects.toThrow(ConflictError);

    // Unused partner can be deleted cleanly
    const unusedPartner = await createPartner(db, wsId, adminId, {
      name: 'Toko Sementara',
      whatsappNumber: '081999888777',
      address: '',
      notes: '',
    });
    await deletePartner(db, wsId, adminId, unusedPartner.id);
    expect(await listPartners(db, wsId, { search: 'Sementara' })).toHaveLength(0);
  });

  it('manages business profile and validates logo uploads', async () => {
    const initial = await getBusinessProfile(db, wsId);
    expect(initial.id).toBeNull();
    expect(initial.timezone).toBe('Asia/Makassar');

    const saved = await upsertBusinessProfile(db, wsId, adminId, {
      businessName: 'UMKM Cemilan Nusantara',
      address: 'Makassar',
      phone: '08111222333',
      timezone: 'Asia/Makassar',
      invoiceFooterNote: 'Transfer BCA 123456',
    });
    expect(saved.businessName).toBe('UMKM Cemilan Nusantara');

    // Invalid magic bytes rejected
    await expect(
      saveBusinessLogo(db, wsId, adminId, Buffer.from('not-a-png'), 'image/png')
    ).rejects.toThrow(ValidationError);

    // Minimal valid PNG header
    const validPng = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00]);
    const withLogo = await saveBusinessLogo(db, wsId, adminId, validPng, 'image/png');
    expect(withLogo.logoPath).toBe(`uploads/${wsId}/business-logo.png`);

    const withoutLogo = await removeBusinessLogo(db, wsId, adminId);
    expect(withoutLogo.logoPath).toBeNull();
  });
});
