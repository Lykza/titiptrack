import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import { createDatabase, type AppDatabase } from '@/db';
import { runMigrations } from '@/db/migrate';
import { auditLogs } from '@/db/schema';
import { ConflictError } from '@/lib/errors';
import { createAgreementVersion } from '@/modules/agreements/application/agreement-service';
import { setupFirstAdmin } from '@/modules/auth/application/auth-service';
import { createConsignment } from '@/modules/consignments/application/consignment-service';
import { getInventoryPositions } from '@/modules/inventory/application/inventory-service';
import { getPartnerProductStock } from '@/modules/inventory/application/ledger-service';
import { createPartner } from '@/modules/partners/application/partner-service';
import { createProduct } from '@/modules/products/application/product-service';
import {
  createReconciliation,
  finalizeReconciliation,
  getReconciliationDetail,
  prepareReconciliation,
  reverseReconciliation,
  updateDraftReconciliation,
} from '@/modules/reconciliations/application/reconciliation-service';
import {
  cancelReturnInTransit,
  listReturns,
  receiveReturn,
  reportStandaloneReturn,
} from '@/modules/returns/application/return-service';

describe('Phase 5 integration: stock reconciliation, return transit, physical receipt, and reversal', () => {
  let db: AppDatabase;
  let adminId: string;
  let wsId: string;

  beforeEach(async () => {
    db = createDatabase(':memory:');
    await runMigrations(db);
    const admin = await setupFirstAdmin(db, {
      name: 'Admin Phase 5',
      email: 'admin5@titiptrack.local',
      password: 'PasswordKuat123!',
    });
    adminId = admin.user.id;
    wsId = admin.user.workspaceId;
  });

  afterEach(() => {
    db.$client.close();
  });

  it('finalizes reconciliation into stock ledger and transit returns, receives returns, and protects reversal integrity', async () => {
    const product = await createProduct(db, wsId, adminId, {
      name: 'Bolu Kukus',
      sku: 'BLK-01',
      defaultSellingPrice: 20_000,
      defaultCommissionPercent: 15,
      unit: 'box',
    });

    const partner = await createPartner(db, wsId, adminId, {
      name: 'Toko Harapan',
      whatsappNumber: '081277776666',
      address: 'Jl. Sudirman 5',
      notes: '',
    });

    await createAgreementVersion(db, wsId, adminId, {
      partnerId: partner.id,
      effectiveFrom: '2026-12-01',
      effectiveUntil: null,
      paymentMode: 'PER_RECONCILIATION',
      returnTerms: 'Retur layak jual',
      damageResponsibility: 'PRODUCER',
      lossResponsibility: 'PARTNER',
      damageChargeValue: null,
      lossChargeValue: 14_000,
      notes: '',
    });

    // Consign 20 units
    await createConsignment(db, wsId, adminId, {
      partnerId: partner.id,
      consignmentDate: '2026-12-10',
      notes: 'Batch awal',
      items: [{ productId: product.id, quantity: 20, lineNotes: '' }],
      confirmImmediately: true,
    });

    const prepared = await prepareReconciliation(db, wsId, partner.id, '2026-12-16');
    expect(prepared.items).toHaveLength(1);
    expect(prepared.items[0]?.availableQuantity).toBe(20);

    // 1. Save Draft first
    const draft = await createReconciliation(db, wsId, adminId, {
      partnerId: partner.id,
      periodStart: '2026-12-10',
      periodEnd: '2026-12-16',
      notes: 'Cek stok akhir pekan',
      items: [
        {
          productId: product.id,
          physicalRemaining: 10,
          returnedQuantity: 0,
          damagedQuantity: 0,
          lostQuantity: 0,
          returnCondition: 'Baik / Layak Jual',
          lineNotes: '',
        },
      ],
      finalizeImmediately: false,
    });
    expect(draft.reconciliation.status).toBe('DRAFT');
    expect(draft.reconciliation.referenceNumber).toBeNull();
    expect(await getPartnerProductStock(db, wsId, partner.id, product.id)).toBe(20);

    // 2. Update draft: 7 physical, 3 returned, 1 damaged, 2 lost -> 7 sold
    await updateDraftReconciliation(db, wsId, adminId, draft.reconciliation.id, {
      partnerId: partner.id,
      periodStart: '2026-12-10',
      periodEnd: '2026-12-16',
      notes: 'Cek stok final',
      items: [
        {
          productId: product.id,
          physicalRemaining: 7,
          returnedQuantity: 3,
          damagedQuantity: 1,
          lostQuantity: 2,
          returnCondition: 'Mendekati kadaluarsa',
          lineNotes: 'Disetujui toko',
        },
      ],
    });

    // 3. Finalize reconciliation
    const finalized = await finalizeReconciliation(db, wsId, adminId, draft.reconciliation.id);
    expect(finalized.reconciliation.status).toBe('FINAL');
    expect(finalized.reconciliation.referenceNumber).toMatch(/^REK-\d{6}-0001$/);
    expect(finalized.totals.totalSoldQuantity).toBe(7);
    expect(finalized.totals.totalGrossSales).toBe(140_000);
    expect(finalized.totals.totalCommissionAmount).toBe(21_000);
    expect(finalized.totals.totalNetSales).toBe(119_000);
    expect(finalized.totals.totalDamageCharge).toBe(0); // PRODUCER responsibility
    expect(finalized.totals.totalLossCharge).toBe(28_000); // 2 * 14,000
    expect(finalized.totals.totalObligation).toBe(147_000);

    // Partner remaining stock MUST match physicalRemaining (7), return transit = 3, producer net = -20
    const positionsBeforeReceipt = await getInventoryPositions(db, wsId);
    expect(positionsBeforeReceipt.partnerPositions[0]?.partnerQuantity).toBe(7);
    expect(positionsBeforeReceipt.partnerPositions[0]?.returnTransitQuantity).toBe(3);
    expect(positionsBeforeReceipt.producerSummaries[0]?.returnedToProducerQty).toBe(0);

    // Return is in transit (not yet received by producer)
    const returnsList = await listReturns(db, wsId, { partnerId: partner.id });
    expect(returnsList).toHaveLength(1);
    expect(returnsList[0]?.status).toBe('IN_TRANSIT');
    expect(returnsList[0]?.reconciliationReference).toBe(finalized.reconciliation.referenceNumber);

    // Reconciliation-linked return cannot be cancelled directly without reversing reconciliation
    await expect(
      cancelReturnInTransit(db, wsId, adminId, returnsList[0]!.id, 'Salah catat')
    ).rejects.toThrow(ConflictError);

    // 4. Receive physical return at producer
    const received = await receiveReturn(db, wsId, adminId, returnsList[0]!.id, 'Diterima gudang');
    expect(received.status).toBe('RECEIVED');

    const positionsAfterReceipt = await getInventoryPositions(db, wsId);
    expect(positionsAfterReceipt.partnerPositions[0]?.partnerQuantity).toBe(7);
    expect(positionsAfterReceipt.partnerPositions[0]?.returnTransitQuantity).toBe(0);
    expect(positionsAfterReceipt.producerSummaries[0]?.returnedToProducerQty).toBe(3);

    // Reversal of reconciliation whose return is already RECEIVED must be rejected
    await expect(
      reverseReconciliation(db, wsId, adminId, finalized.reconciliation.id, {
        reason: 'Coba balikkan',
      })
    ).rejects.toThrow(ConflictError);

    // 5. Second reconciliation on remaining 7 units (physical 2, return 2, sold 3) -> reverse BEFORE receipt
    const rec2 = await createReconciliation(db, wsId, adminId, {
      partnerId: partner.id,
      periodStart: '2026-12-17',
      periodEnd: '2026-12-20',
      notes: '',
      items: [
        {
          productId: product.id,
          physicalRemaining: 2,
          returnedQuantity: 2,
          damagedQuantity: 0,
          lostQuantity: 0,
          returnCondition: 'Kemasan penyok',
          lineNotes: '',
        },
      ],
      finalizeImmediately: true,
    });
    expect(rec2.reconciliation.referenceNumber).toMatch(/^REK-\d{6}-0002$/);
    expect(await getPartnerProductStock(db, wsId, partner.id, product.id)).toBe(2);

    const reversed2 = await reverseReconciliation(db, wsId, adminId, rec2.reconciliation.id, {
      reason: 'Koreksi hitung ulang',
    });
    expect(reversed2.reconciliation.status).toBe('REVERSED');
    expect(reversed2.returns[0]?.status).toBe('CANCELLED');
    // Stock restored back to 7 and transit cleared
    expect(await getPartnerProductStock(db, wsId, partner.id, product.id)).toBe(7);
    const posAfterRev = await getInventoryPositions(db, wsId);
    expect(posAfterRev.partnerPositions[0]?.returnTransitQuantity).toBe(0);

    // 6. Standalone return report & cancel
    const standalone = await reportStandaloneReturn(db, wsId, adminId, {
      partnerId: partner.id,
      productId: product.id,
      quantity: 2,
      condition: 'Stok berlebih',
      notes: 'Retur tengah periode',
    });
    expect(standalone.status).toBe('IN_TRANSIT');
    expect(await getPartnerProductStock(db, wsId, partner.id, product.id)).toBe(5);

    const cancelledStandalone = await cancelReturnInTransit(
      db,
      wsId,
      adminId,
      standalone.id,
      'Toko batal kembalikan'
    );
    expect(cancelledStandalone.status).toBe('CANCELLED');
    expect(await getPartnerProductStock(db, wsId, partner.id, product.id)).toBe(7);

    // Check audit logs recorded
    const recDetail = await getReconciliationDetail(db, wsId, finalized.reconciliation.id);
    expect(recDetail.reconciliation.status).toBe('FINAL');
    const recAudits = await db
      .select()
      .from(auditLogs)
      .where(eq(auditLogs.entityType, 'reconciliations'))
      .all();
    expect(recAudits.length).toBeGreaterThanOrEqual(5);
  });
});
