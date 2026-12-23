import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import { createDatabase, runWriteTransaction, type AppDatabase } from '@/db';
import { runMigrations } from '@/db/migrate';
import { auditLogs } from '@/db/schema';
import { ConflictError } from '@/lib/errors';
import { createAgreementVersion } from '@/modules/agreements/application/agreement-service';
import { setupFirstAdmin } from '@/modules/auth/application/auth-service';
import { createConsignment } from '@/modules/consignments/application/consignment-service';
import {
  createStockAdjustment,
  getInventoryPositions,
  listStockLedger,
} from '@/modules/inventory/application/inventory-service';
import { appendStockMovement } from '@/modules/inventory/application/ledger-service';
import { createPartner } from '@/modules/partners/application/partner-service';
import { createProduct } from '@/modules/products/application/product-service';

describe('Phase 4 integration: stock positions, location separation, and audited adjustments', () => {
  let db: AppDatabase;
  let adminId: string;
  let wsId: string;

  beforeEach(async () => {
    db = createDatabase(':memory:');
    await runMigrations(db);
    const admin = await setupFirstAdmin(db, {
      name: 'Admin Phase 4',
      email: 'admin4@titiptrack.local',
      password: 'PasswordKuat123!',
    });
    adminId = admin.user.id;
    wsId = admin.user.workspaceId;
  });

  afterEach(() => {
    db.$client.close();
  });

  it('separates PARTNER, RETURN_TRANSIT, and PRODUCER balances and audits stock adjustments', async () => {
    const product = await createProduct(db, wsId, adminId, {
      name: 'Kerupuk Udang',
      sku: 'KRP-01',
      defaultSellingPrice: 18_000,
      defaultCommissionPercent: 15,
      unit: 'pack',
    });

    const partner = await createPartner(db, wsId, adminId, {
      name: 'Toko Sentosa',
      whatsappNumber: '081344445555',
      address: 'Jl. Veteran 8',
      notes: '',
    });

    await createAgreementVersion(db, wsId, adminId, {
      partnerId: partner.id,
      effectiveFrom: '2026-12-01',
      effectiveUntil: null,
      paymentMode: 'PER_RECONCILIATION',
      returnTerms: 'Retur diterima fisik',
      damageResponsibility: 'PRODUCER',
      lossResponsibility: 'PARTNER',
      damageChargeValue: null,
      lossChargeValue: 12_000,
      notes: '',
    });

    // Producer initial stock adjustment (+30)
    await createStockAdjustment(db, wsId, adminId, {
      location: 'PRODUCER',
      direction: 'INCREASE',
      partnerId: null,
      productId: product.id,
      quantity: 30,
      reason: 'Stok awal produksi',
      notes: 'Batch 1',
    });

    // Confirm consignment of 12 units (PRODUCER -> PARTNER)
    await createConsignment(db, wsId, adminId, {
      partnerId: partner.id,
      consignmentDate: '2026-12-16',
      notes: 'Kiriman perdana',
      items: [{ productId: product.id, quantity: 12, lineNotes: '' }],
      confirmImmediately: true,
    });

    // Partner positive adjustment (+3) and negative adjustment (-5) -> net partner = 10
    await createStockAdjustment(db, wsId, adminId, {
      location: 'PARTNER',
      direction: 'INCREASE',
      partnerId: partner.id,
      productId: product.id,
      quantity: 3,
      reason: 'Koreksi selisih hitung awal',
      notes: '',
    });
    await createStockAdjustment(db, wsId, adminId, {
      location: 'PARTNER',
      direction: 'DECREASE',
      partnerId: partner.id,
      productId: product.id,
      quantity: 5,
      reason: 'Koreksi kelebihan catat awal',
      notes: '',
    });

    // Negative adjustment exceeding remaining partner stock (10) must be rejected
    await expect(
      createStockAdjustment(db, wsId, adminId, {
        location: 'PARTNER',
        direction: 'DECREASE',
        partnerId: partner.id,
        productId: product.id,
        quantity: 11,
        reason: 'Coba kurangi berlebih',
        notes: '',
      })
    ).rejects.toThrow(ConflictError);

    // Simulate return reported (PARTNER -> RETURN_TRANSIT 4) and partially received (RETURN_TRANSIT -> PRODUCER 1)
    await runWriteTransaction(db, async (tx) => {
      await appendStockMovement(tx, {
        workspaceId: wsId,
        partnerId: partner.id,
        productId: product.id,
        sourceType: 'RETURN_TRANSIT_IN',
        sourceId: 'ret-1',
        locationFrom: 'PARTNER',
        locationTo: 'RETURN_TRANSIT',
        quantity: 4,
        createdBy: adminId,
        notes: 'Retur dilaporkan toko',
      });
      await appendStockMovement(tx, {
        workspaceId: wsId,
        partnerId: partner.id,
        productId: product.id,
        sourceType: 'RETURN_RECEIVED',
        sourceId: 'ret-1',
        locationFrom: 'RETURN_TRANSIT',
        locationTo: 'PRODUCER',
        quantity: 1,
        createdBy: adminId,
        notes: 'Retur diterima sebagian oleh produsen',
      });
    });

    const positions = await getInventoryPositions(db, wsId);
    expect(positions.partnerPositions).toHaveLength(1);
    // Partner = 12 + 3 - 5 - 4 = 6; Return Transit = 4 - 1 = 3
    expect(positions.partnerPositions[0]?.partnerQuantity).toBe(6);
    expect(positions.partnerPositions[0]?.returnTransitQuantity).toBe(3);
    expect(positions.totals.totalPartnerUnits).toBe(6);
    expect(positions.totals.totalReturnTransitUnits).toBe(3);

    expect(positions.producerSummaries).toHaveLength(1);
    // Producer: +30 (adj) - 12 (consigned) + 1 (return received) = 19
    expect(positions.producerSummaries[0]?.consignedOutQty).toBe(12);
    expect(positions.producerSummaries[0]?.returnedToProducerQty).toBe(1);
    expect(positions.producerSummaries[0]?.producerAdjustmentNetQty).toBe(30);
    expect(positions.producerSummaries[0]?.netProducerMovementQty).toBe(19);

    // Ledger filtering by location and sourceType
    const transitEntries = await listStockLedger(db, wsId, { location: 'RETURN_TRANSIT' });
    expect(transitEntries).toHaveLength(2);

    const adjustmentEntries = await listStockLedger(db, wsId, { sourceType: 'ADJUSTMENT' });
    expect(adjustmentEntries).toHaveLength(3);

    const auditEntries = await db
      .select()
      .from(auditLogs)
      .where(eq(auditLogs.entityType, 'stock_ledger'))
      .all();
    expect(auditEntries).toHaveLength(3);
    expect(auditEntries.every((a) => a.action === 'STOCK_ADJUSTMENT_RECORDED')).toBe(true);
  });
});
