import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import { createDatabase, type AppDatabase } from '@/db';
import { runMigrations } from '@/db/migrate';
import { auditLogs } from '@/db/schema';
import { ConflictError, ValidationError } from '@/lib/errors';
import { createAgreementVersion } from '@/modules/agreements/application/agreement-service';
import { setupFirstAdmin } from '@/modules/auth/application/auth-service';
import { createConsignment } from '@/modules/consignments/application/consignment-service';
import {
  createInvoice,
  getInvoiceDetail,
  listBillableReconciliations,
  voidInvoice,
} from '@/modules/finance/application/invoice-service';
import {
  recordPayment,
  reversePayment,
} from '@/modules/finance/application/payment-service';
import { createPartner } from '@/modules/partners/application/partner-service';
import { createProduct } from '@/modules/products/application/product-service';
import {
  createReconciliation,
  reverseReconciliation,
} from '@/modules/reconciliations/application/reconciliation-service';

describe('Phase 6 integration: invoices, duplicate prevention, partial payments, and allocations', () => {
  let db: AppDatabase;
  let adminId: string;
  let wsId: string;

  beforeEach(async () => {
    db = createDatabase(':memory:');
    await runMigrations(db);
    const admin = await setupFirstAdmin(db, {
      name: 'Admin Phase 6',
      email: 'admin6@titiptrack.local',
      password: 'PasswordKuat123!',
    });
    adminId = admin.user.id;
    wsId = admin.user.workspaceId;
  });

  afterEach(() => {
    db.$client.close();
  });

  it('prevents duplicate billing, supports combined & per-reconciliation invoices, and manages multi-invoice partial payments', async () => {
    const product = await createProduct(db, wsId, adminId, {
      name: 'Kue Lapis',
      sku: 'KLP-01',
      defaultSellingPrice: 20_000,
      defaultCommissionPercent: 10, // Net 18,000 per unit
      unit: 'box',
    });

    const partner = await createPartner(db, wsId, adminId, {
      name: 'Toko Makmur',
      whatsappNumber: '081255554444',
      address: 'Jl. Pelita 20',
      notes: '',
    });

    await createAgreementVersion(db, wsId, adminId, {
      partnerId: partner.id,
      effectiveFrom: '2026-12-01',
      effectiveUntil: null,
      paymentMode: 'COMBINED',
      returnTerms: 'Retur layak jual',
      damageResponsibility: 'PRODUCER',
      lossResponsibility: 'PARTNER',
      damageChargeValue: null,
      lossChargeValue: 15_000,
      notes: '',
    });

    // Consign 30 units
    await createConsignment(db, wsId, adminId, {
      partnerId: partner.id,
      consignmentDate: '2026-12-05',
      notes: '',
      items: [{ productId: product.id, quantity: 30, lineNotes: '' }],
      confirmImmediately: true,
    });

    // Reconciliation 1: 10 sold (net 180,000), 20 remaining
    const rec1 = await createReconciliation(db, wsId, adminId, {
      partnerId: partner.id,
      periodStart: '2026-12-05',
      periodEnd: '2026-12-10',
      notes: '',
      items: [
        {
          productId: product.id,
          physicalRemaining: 20,
          returnedQuantity: 0,
          damagedQuantity: 0,
          lostQuantity: 0,
          returnCondition: 'Baik',
          lineNotes: '',
        },
      ],
      finalizeImmediately: true,
    });

    // Reconciliation 2: 5 sold (net 90,000) + 1 lost (15,000) = 105,000, 14 remaining
    const rec2 = await createReconciliation(db, wsId, adminId, {
      partnerId: partner.id,
      periodStart: '2026-12-11',
      periodEnd: '2026-12-15',
      notes: '',
      items: [
        {
          productId: product.id,
          physicalRemaining: 14,
          returnedQuantity: 0,
          damagedQuantity: 0,
          lostQuantity: 1,
          returnCondition: 'Baik',
          lineNotes: '',
        },
      ],
      finalizeImmediately: true,
    });

    // Reconciliation 3: 4 sold (net 72,000), 10 remaining
    const rec3 = await createReconciliation(db, wsId, adminId, {
      partnerId: partner.id,
      periodStart: '2026-12-16',
      periodEnd: '2026-12-18',
      notes: '',
      items: [
        {
          productId: product.id,
          physicalRemaining: 10,
          returnedQuantity: 0,
          damagedQuantity: 0,
          lostQuantity: 0,
          returnCondition: 'Baik',
          lineNotes: '',
        },
      ],
      finalizeImmediately: true,
    });

    const billableBefore = await listBillableReconciliations(db, wsId, partner.id);
    expect(billableBefore.reconciliations).toHaveLength(3);

    // 1. Create combined invoice for rec1 + rec2 -> total = 180,000 + 105,000 = 285,000
    const inv1 = await createInvoice(db, wsId, adminId, {
      partnerId: partner.id,
      billingMode: 'COMBINED',
      reconciliationIds: [rec1.reconciliation.id, rec2.reconciliation.id],
      issueDate: '2026-12-16',
      dueDate: '2026-12-23',
      notes: 'Tagihan gabungan 1',
      adjustments: [],
      issueImmediately: true,
    });
    expect(inv1.invoice.invoiceNumber).toMatch(/^INV-\d{6}-0001$/);
    expect(inv1.invoice.totalAmount).toBe(285_000);
    expect(inv1.invoice.status).toBe('ISSUED');

    // Duplicate billing of rec1 or rec2 MUST fail
    await expect(
      createInvoice(db, wsId, adminId, {
        partnerId: partner.id,
        billingMode: 'PER_RECONCILIATION',
        reconciliationIds: [rec1.reconciliation.id],
        issueDate: '2026-12-16',
        dueDate: null,
        notes: '',
        adjustments: [],
        issueImmediately: true,
      })
    ).rejects.toThrow(ConflictError);

    // Reversing a reconciliation that is on an active invoice MUST fail
    await expect(
      reverseReconciliation(db, wsId, adminId, rec1.reconciliation.id, {
        reason: 'Coba balikkan saat sudah ditagihkan',
      })
    ).rejects.toThrow(ConflictError);

    // 2. Create per-reconciliation invoice for rec3 (72,000), then void and re-bill with adjustment
    const invTemp = await createInvoice(db, wsId, adminId, {
      partnerId: partner.id,
      billingMode: 'PER_RECONCILIATION',
      reconciliationIds: [rec3.reconciliation.id],
      issueDate: '2026-12-18',
      dueDate: null,
      notes: '',
      adjustments: [],
      issueImmediately: true,
    });
    expect(invTemp.invoice.totalAmount).toBe(72_000);

    const voided = await voidInvoice(db, wsId, adminId, invTemp.invoice.id, {
      reason: 'Perlu tambahan potongan promosi',
    });
    expect(voided.invoice.status).toBe('VOIDED');

    // Now rec3 is billable again
    const inv2 = await createInvoice(db, wsId, adminId, {
      partnerId: partner.id,
      billingMode: 'PER_RECONCILIATION',
      reconciliationIds: [rec3.reconciliation.id],
      issueDate: '2026-12-18',
      dueDate: null,
      notes: 'Tagihan revisi dengan potongan',
      adjustments: [{ description: 'Potongan promosi akhir tahun', amount: -2_000 }],
      issueImmediately: true,
    });
    expect(inv2.invoice.totalAmount).toBe(70_000);

    // 3. Payment 1: 200,000 split across inv1 (130,000 partial) and inv2 (70,000 full)
    const pay1 = await recordPayment(db, wsId, adminId, {
      partnerId: partner.id,
      paymentDate: '2026-12-19',
      amount: 200_000,
      paymentMethod: 'TRANSFER',
      reference: 'BCA-001',
      notes: 'Pembayaran tahap 1',
      allocations: [
        { invoiceId: inv1.invoice.id, allocatedAmount: 130_000 },
        { invoiceId: inv2.invoice.id, allocatedAmount: 70_000 },
      ],
    });
    expect(pay1.paymentNumber).toMatch(/^PAY-\d{6}-0001$/);

    const inv1AfterPay1 = await getInvoiceDetail(db, wsId, inv1.invoice.id);
    expect(inv1AfterPay1.invoice.status).toBe('PARTIALLY_PAID');
    expect(inv1AfterPay1.paidAmount).toBe(130_000);
    expect(inv1AfterPay1.outstandingAmount).toBe(155_000);

    const inv2AfterPay1 = await getInvoiceDetail(db, wsId, inv2.invoice.id);
    expect(inv2AfterPay1.invoice.status).toBe('PAID');
    expect(inv2AfterPay1.outstandingAmount).toBe(0);

    // Voiding inv1 when it has active payment allocations MUST fail
    await expect(
      voidInvoice(db, wsId, adminId, inv1.invoice.id, { reason: 'Coba void tagihan terbayar' })
    ).rejects.toThrow(ConflictError);

    // Allocation exceeding outstanding (155,000) MUST fail
    await expect(
      recordPayment(db, wsId, adminId, {
        partnerId: partner.id,
        paymentDate: '2026-12-20',
        amount: 160_000,
        paymentMethod: 'CASH',
        reference: '',
        notes: '',
        allocations: [{ invoiceId: inv1.invoice.id, allocatedAmount: 160_000 }],
      })
    ).rejects.toThrow(ConflictError);

    // Allocation sum mismatch MUST fail
    await expect(
      recordPayment(db, wsId, adminId, {
        partnerId: partner.id,
        paymentDate: '2026-12-20',
        amount: 100_000,
        paymentMethod: 'CASH',
        reference: '',
        notes: '',
        allocations: [{ invoiceId: inv1.invoice.id, allocatedAmount: 80_000 }],
      })
    ).rejects.toThrow(ValidationError);

    // 4. Payment 2 settles remaining 155,000 on inv1 -> PAID
    const pay2 = await recordPayment(db, wsId, adminId, {
      partnerId: partner.id,
      paymentDate: '2026-12-20',
      amount: 155_000,
      paymentMethod: 'QRIS',
      reference: 'QR-999',
      notes: 'Pelunasan',
      allocations: [{ invoiceId: inv1.invoice.id, allocatedAmount: 155_000 }],
    });

    const inv1Settled = await getInvoiceDetail(db, wsId, inv1.invoice.id);
    expect(inv1Settled.invoice.status).toBe('PAID');
    expect(inv1Settled.outstandingAmount).toBe(0);

    // 5. Reverse pay2 -> inv1 reverts cleanly to PARTIALLY_PAID with 155,000 outstanding
    const reversedPay2 = await reversePayment(db, wsId, adminId, pay2.id, {
      reason: 'Dana gagal kliring',
    });
    expect(reversedPay2.status).toBe('REVERSED');

    const inv1AfterRev = await getInvoiceDetail(db, wsId, inv1.invoice.id);
    expect(inv1AfterRev.invoice.status).toBe('PARTIALLY_PAID');
    expect(inv1AfterRev.paidAmount).toBe(130_000);
    expect(inv1AfterRev.outstandingAmount).toBe(155_000);

    const invoiceAudits = await db
      .select()
      .from(auditLogs)
      .where(eq(auditLogs.entityType, 'invoices'))
      .all();
    const paymentAudits = await db
      .select()
      .from(auditLogs)
      .where(eq(auditLogs.entityType, 'payments'))
      .all();
    expect(invoiceAudits.length).toBeGreaterThanOrEqual(4);
    expect(paymentAudits.length).toBeGreaterThanOrEqual(3);
  });
});
