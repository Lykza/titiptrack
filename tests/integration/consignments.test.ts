import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import { createDatabase, runWriteTransaction, type AppDatabase } from '@/db';
import { runMigrations } from '@/db/migrate';
import { auditLogs } from '@/db/schema';
import { ConflictError, ValidationError } from '@/lib/errors';
import {
  createAgreementVersion,
  upsertPartnerProductOverride,
} from '@/modules/agreements/application/agreement-service';
import { setupFirstAdmin } from '@/modules/auth/application/auth-service';
import {
  cancelDraftConsignment,
  confirmConsignment,
  createBatchConsignments,
  createConsignment,
  getConsignmentDetail,
  listConsignments,
  previewConsignmentTerms,
  previewProductDistributionTerms,
  reverseConsignment,
  updateDraftConsignment,
} from '@/modules/consignments/application/consignment-service';
import {
  appendStockMovement,
  getPartnerProductStock,
} from '@/modules/inventory/application/ledger-service';
import { createPartner } from '@/modules/partners/application/partner-service';
import { setWorkspacePlan } from '@/modules/plans/application/plan-service';
import {
  createProduct,
  setProductActive,
  updateProduct,
} from '@/modules/products/application/product-service';

describe('Phase 3 integration: consignments, snapshots, and stock ledger movements', () => {
  let db: AppDatabase;
  let adminId: string;
  let wsId: string;

  beforeEach(async () => {
    db = createDatabase(':memory:');
    await runMigrations(db);
    const admin = await setupFirstAdmin(db, {
      name: 'Admin Phase 3',
      email: 'admin3@titiptrack.local',
      password: 'PasswordKuat123!',
    });
    adminId = admin.user.id;
    wsId = admin.user.workspaceId;
  });

  afterEach(() => {
    db.$client.close();
  });

  it('handles draft -> confirm, preserves historical snapshots after master changes, and reverses cleanly', async () => {
    const productA = await createProduct(db, wsId, adminId, {
      name: 'Kue Brownies',
      sku: 'BRW-01',
      defaultSellingPrice: 25_000,
      defaultCommissionPercent: 15,
      unit: 'box',
    });
    const productB = await createProduct(db, wsId, adminId, {
      name: 'Keripik Singkong',
      sku: 'KSG-01',
      defaultSellingPrice: 12_000,
      defaultCommissionPercent: 10,
      unit: 'pack',
    });

    const partner = await createPartner(db, wsId, adminId, {
      name: 'Toko Berkah',
      whatsappNumber: '081234567890',
      address: 'Jl. Ahmad Yani 1',
      notes: '',
    });

    // Cannot create consignment without an active agreement
    await expect(
      createConsignment(db, wsId, adminId, {
        partnerId: partner.id,
        consignmentDate: '2026-12-16',
        notes: '',
        items: [{ productId: productA.id, quantity: 5, lineNotes: '' }],
        confirmImmediately: false,
      })
    ).rejects.toThrow(ValidationError);

    await createAgreementVersion(db, wsId, adminId, {
      partnerId: partner.id,
      effectiveFrom: '2026-12-01',
      effectiveUntil: null,
      paymentMode: 'PER_RECONCILIATION',
      returnTerms: 'Retur H-2',
      damageResponsibility: 'PRODUCER',
      lossResponsibility: 'PARTNER',
      damageChargeValue: null,
      lossChargeValue: 18_000,
      notes: 'Kesepakatan awal',
    });

    await upsertPartnerProductOverride(db, wsId, adminId, {
      partnerId: partner.id,
      productId: productA.id,
      sellingPrice: 27_000,
      commissionPercent: 20,
      damageChargeValue: null,
      lossChargeValue: 20_000,
      effectiveFrom: '2026-12-01',
      effectiveUntil: null,
    });

    const preview = await previewConsignmentTerms(db, wsId, partner.id, '2026-12-16');
    expect(preview.agreementError).toBeNull();
    expect(preview.agreement?.versionNumber).toBe(1);
    const previewA = preview.productTerms.find((p) => p.productId === productA.id);
    expect(previewA?.sellingPrice).toBe(27_000);
    expect(previewA?.commissionBps).toBe(2000);

    // 1. Create Draft
    const draft = await createConsignment(db, wsId, adminId, {
      partnerId: partner.id,
      consignmentDate: '2026-12-16',
      notes: 'Pengiriman pagi',
      items: [{ productId: productA.id, quantity: 10, lineNotes: 'Batch 1' }],
      confirmImmediately: false,
    });
    expect(draft.consignment.status).toBe('DRAFT');
    expect(draft.consignment.referenceNumber).toBeNull();
    expect(draft.ledgerEntries).toHaveLength(0);
    expect(await getPartnerProductStock(db, wsId, partner.id, productA.id)).toBe(0);

    // 2. Update Draft
    const updatedDraft = await updateDraftConsignment(db, wsId, adminId, draft.consignment.id, {
      partnerId: partner.id,
      consignmentDate: '2026-12-16',
      notes: 'Pengiriman siang',
      items: [
        { productId: productA.id, quantity: 12, lineNotes: 'Batch 1 revisi' },
        { productId: productB.id, quantity: 8, lineNotes: '' },
      ],
    });
    expect(updatedDraft.totals.totalQuantity).toBe(20);

    // 3. Confirm Draft -> TTP number issued, stock ledger updated
    const confirmed = await confirmConsignment(db, wsId, adminId, draft.consignment.id);
    expect(confirmed.consignment.status).toBe('CONFIRMED');
    expect(confirmed.consignment.referenceNumber).toMatch(/^TTP-\d{6}-0001$/);
    expect(confirmed.ledgerEntries).toHaveLength(2);
    expect(await getPartnerProductStock(db, wsId, partner.id, productA.id)).toBe(12);
    expect(await getPartnerProductStock(db, wsId, partner.id, productB.id)).toBe(8);

    // Editing or cancelling a confirmed consignment is forbidden
    await expect(
      updateDraftConsignment(db, wsId, adminId, confirmed.consignment.id, {
        partnerId: partner.id,
        consignmentDate: '2026-12-16',
        notes: 'Coba ubah',
        items: [{ productId: productA.id, quantity: 1, lineNotes: '' }],
      })
    ).rejects.toThrow(ConflictError);

    await expect(cancelDraftConsignment(db, wsId, adminId, confirmed.consignment.id)).rejects.toThrow(
      ConflictError
    );

    // 4. Master product & agreement changes MUST NOT alter historical confirmed snapshot
    await updateProduct(db, wsId, adminId, productB.id, {
      name: 'Keripik Singkong Balado',
      sku: 'KSG-01',
      defaultSellingPrice: 15_000,
      defaultCommissionPercent: 18,
      unit: 'pack',
    });
    await createAgreementVersion(db, wsId, adminId, {
      partnerId: partner.id,
      effectiveFrom: '2026-12-16',
      effectiveUntil: null,
      paymentMode: 'COMBINED',
      returnTerms: 'Tidak ada retur',
      damageResponsibility: 'PARTNER',
      lossResponsibility: 'PARTNER',
      damageChargeValue: 10_000,
      lossChargeValue: 10_000,
      notes: 'Kesepakatan v2',
    });

    const historicalReloaded = await getConsignmentDetail(db, wsId, confirmed.consignment.id);
    const historicalB = historicalReloaded.items.find((i) => i.productId === productB.id);
    expect(historicalB?.sellingPriceSnapshot).toBe(12_000);
    expect(historicalB?.commissionBpsSnapshot).toBe(1000);
    expect(historicalB?.agreementSnapshot.agreementVersionNumber).toBe(1);
    expect(historicalB?.agreementSnapshot.paymentMode).toBe('PER_RECONCILIATION');

    // 5. Direct confirmation uses new terms and increments TTP sequence
    const directConfirmed = await createConsignment(db, wsId, adminId, {
      partnerId: partner.id,
      consignmentDate: '2026-12-16',
      notes: 'Pengiriman kedua',
      items: [{ productId: productB.id, quantity: 5, lineNotes: '' }],
      confirmImmediately: true,
    });
    expect(directConfirmed.consignment.referenceNumber).toMatch(/^TTP-\d{6}-0002$/);
    expect(directConfirmed.items[0]?.sellingPriceSnapshot).toBe(15_000);
    expect(directConfirmed.items[0]?.agreementSnapshot.agreementVersionNumber).toBe(2);
    expect(await getPartnerProductStock(db, wsId, partner.id, productB.id)).toBe(13);

    // 6. Reversal fails if partner stock is insufficient, succeeds when sufficient
    await runWriteTransaction(db, async (tx) => {
      await appendStockMovement(tx, {
        workspaceId: wsId,
        partnerId: partner.id,
        productId: productB.id,
        sourceType: 'RECONCILIATION_SALE',
        sourceId: 'sim-rek-1',
        locationFrom: 'PARTNER',
        locationTo: null,
        quantity: 10,
        createdBy: adminId,
        notes: 'Simulasi terjual',
      });
    });
    // Remaining stock for productB at partner is 13 - 10 = 3; reversing 8 must fail
    await expect(
      reverseConsignment(db, wsId, adminId, confirmed.consignment.id, {
        reason: 'Salah jumlah input',
      })
    ).rejects.toThrow(ConflictError);

    // Reversing directConfirmed (qty 5) also fails since only 3 remain
    await expect(
      reverseConsignment(db, wsId, adminId, directConfirmed.consignment.id, {
        reason: 'Salah kirim',
      })
    ).rejects.toThrow(ConflictError);

    // Restore 2 units via adjustment so 5 remain, then reverse directConfirmed cleanly
    await runWriteTransaction(db, async (tx) => {
      await appendStockMovement(tx, {
        workspaceId: wsId,
        partnerId: partner.id,
        productId: productB.id,
        sourceType: 'ADJUSTMENT',
        sourceId: 'sim-adj-1',
        locationFrom: 'PRODUCER',
        locationTo: 'PARTNER',
        quantity: 2,
        createdBy: adminId,
        notes: 'Penyesuaian',
      });
    });

    const reversed = await reverseConsignment(db, wsId, adminId, directConfirmed.consignment.id, {
      reason: 'Batalkan kiriman kedua',
    });
    expect(reversed.consignment.status).toBe('REVERSED');
    expect(reversed.consignment.reversalReason).toBe('Batalkan kiriman kedua');
    expect(await getPartnerProductStock(db, wsId, partner.id, productB.id)).toBe(0);

    const list = await listConsignments(db, wsId, { partnerId: partner.id });
    expect(list).toHaveLength(2);

    const logs = await db
      .select()
      .from(auditLogs)
      .where(eq(auditLogs.entityType, 'consignments'))
      .all();
    const draftLogs = logs.filter((l) => l.entityId === draft.consignment.id).map((l) => l.action);
    const directLogs = logs
      .filter((l) => l.entityId === directConfirmed.consignment.id)
      .map((l) => l.action);
    expect(draftLogs).toEqual([
      'CONSIGNMENT_DRAFT_CREATED',
      'CONSIGNMENT_DRAFT_UPDATED',
      'CONSIGNMENT_CONFIRMED',
    ]);
    expect(directLogs).toEqual([
      'CONSIGNMENT_CREATED_CONFIRMED',
      'CONSIGNMENT_REVERSED',
    ]);
  });

  it('cancels a draft consignment without stock impact and blocks inactive products', async () => {
    const product = await createProduct(db, wsId, adminId, {
      name: 'Dodol Garut',
      sku: 'DDG-01',
      defaultSellingPrice: 20_000,
      defaultCommissionPercent: 15,
      unit: 'box',
    });
    const partner = await createPartner(db, wsId, adminId, {
      name: 'Toko Jaya',
      whatsappNumber: '081299998888',
      address: '',
      notes: '',
    });
    await createAgreementVersion(db, wsId, adminId, {
      partnerId: partner.id,
      effectiveFrom: '2026-12-01',
      effectiveUntil: null,
      paymentMode: 'PER_RECONCILIATION',
      returnTerms: '',
      damageResponsibility: 'PRODUCER',
      lossResponsibility: 'PRODUCER',
      damageChargeValue: null,
      lossChargeValue: null,
      notes: '',
    });

    const draft = await createConsignment(db, wsId, adminId, {
      partnerId: partner.id,
      consignmentDate: '2026-12-16',
      notes: '',
      items: [{ productId: product.id, quantity: 4, lineNotes: '' }],
      confirmImmediately: false,
    });

    const cancelled = await cancelDraftConsignment(db, wsId, adminId, draft.consignment.id);
    expect(cancelled.consignment.status).toBe('CANCELLED');
    expect(await getPartnerProductStock(db, wsId, partner.id, product.id)).toBe(0);

    await setProductActive(db, wsId, adminId, product.id, false);
    await expect(
      createConsignment(db, wsId, adminId, {
        partnerId: partner.id,
        consignmentDate: '2026-12-16',
        notes: '',
        items: [{ productId: product.id, quantity: 2, lineNotes: '' }],
        confirmImmediately: true,
      })
    ).rejects.toThrow(ValidationError);
  });

  it('previews and distributes one product across multiple partners atomically', async () => {
    await setWorkspacePlan(db, adminId, wsId, 'PRO');
    const product = await createProduct(db, wsId, adminId, {
      name: 'Kue Nastar',
      sku: 'KNS-01',
      defaultSellingPrice: 40_000,
      defaultCommissionPercent: 15,
      defaultDamageCharge: 25_000,
      defaultLossCharge: 30_000,
      unit: 'toples',
    });

    const partnerA = await createPartner(db, wsId, adminId, {
      name: 'Toko Alpha',
      whatsappNumber: '081111111111',
      address: '',
      notes: '',
    });
    const partnerB = await createPartner(db, wsId, adminId, {
      name: 'Toko Beta',
      whatsappNumber: '081222222222',
      address: '',
      notes: '',
    });
    const partnerNoAgr = await createPartner(db, wsId, adminId, {
      name: 'Toko Belum Kontrak',
      whatsappNumber: '081333333333',
      address: '',
      notes: '',
    });

    for (const p of [partnerA, partnerB]) {
      await createAgreementVersion(db, wsId, adminId, {
        partnerId: p.id,
        effectiveFrom: '2026-12-01',
        effectiveUntil: null,
        paymentMode: 'PER_RECONCILIATION',
        returnTerms: '',
        damageResponsibility: 'PARTNER',
        lossResponsibility: 'PARTNER',
        damageChargeValue: null,
        lossChargeValue: null,
        notes: '',
      });
    }

    await upsertPartnerProductOverride(db, wsId, adminId, {
      partnerId: partnerB.id,
      productId: product.id,
      sellingPrice: 45_000,
      commissionPercent: 20,
      damageChargeValue: null,
      lossChargeValue: null,
      effectiveFrom: '2026-12-01',
      effectiveUntil: null,
    });

    const preview = await previewProductDistributionTerms(db, wsId, product.id, '2026-12-18');
    expect(preview.partnerTerms).toHaveLength(3);
    expect(
      preview.partnerTerms.find((t) => t.partnerId === partnerNoAgr.id)?.agreementError
    ).toBeTruthy();
    const betaPreview = preview.partnerTerms.find((t) => t.partnerId === partnerB.id)!;
    expect(betaPreview.sellingPrice).toBe(45_000);
    expect(betaPreview.commissionBps).toBe(2000);
    expect(betaPreview.damageChargeValue).toBe(25_000);
    expect(betaPreview.hasPartnerOverride).toBe(true);

    // Atomic rollback if any selected partner fails validation
    await expect(
      createBatchConsignments(db, wsId, adminId, {
        productId: product.id,
        consignmentDate: '2026-12-18',
        notes: 'Batch gagal',
        confirmImmediately: true,
        allocations: [
          { partnerId: partnerA.id, quantity: 5, lineNotes: '' },
          { partnerId: partnerNoAgr.id, quantity: 3, lineNotes: '' },
        ],
      })
    ).rejects.toThrow(ValidationError);
    expect(await getPartnerProductStock(db, wsId, partnerA.id, product.id)).toBe(0);

    // Batch success across partnerA and partnerB
    const created = await createBatchConsignments(db, wsId, adminId, {
      productId: product.id,
      consignmentDate: '2026-12-18',
      notes: 'Distribusi Jumat',
      confirmImmediately: true,
      allocations: [
        { partnerId: partnerA.id, quantity: 6, lineNotes: 'Rak depan' },
        { partnerId: partnerB.id, quantity: 4, lineNotes: '' },
      ],
    });

    expect(created).toHaveLength(2);
    expect(created[0]?.consignment.referenceNumber).toMatch(/^TTP-/);
    expect(created[1]?.consignment.referenceNumber).toMatch(/^TTP-/);
    expect(created[0]?.consignment.referenceNumber).not.toBe(
      created[1]?.consignment.referenceNumber
    );
    expect(await getPartnerProductStock(db, wsId, partnerA.id, product.id)).toBe(6);
    expect(await getPartnerProductStock(db, wsId, partnerB.id, product.id)).toBe(4);
  });
});
