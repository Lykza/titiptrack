import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createDatabase, type AppDatabase } from '@/db';
import { runMigrations } from '@/db/migrate';
import { createAgreementVersion } from '@/modules/agreements/application/agreement-service';
import { setupFirstAdmin } from '@/modules/auth/application/auth-service';
import { createConsignment } from '@/modules/consignments/application/consignment-service';
import { createInvoice } from '@/modules/finance/application/invoice-service';
import { recordPayment } from '@/modules/finance/application/payment-service';
import { createPartner } from '@/modules/partners/application/partner-service';
import { createProduct } from '@/modules/products/application/product-service';
import { createReconciliation } from '@/modules/reconciliations/application/reconciliation-service';
import {
  getDashboardSummary,
  getOperationalFinancialReport,
} from '@/modules/reporting/application/reporting-service';
import { receiveReturn } from '@/modules/returns/application/return-service';

describe('Phase 8 integration: dashboard KPIs and operational/financial reports', () => {
  let db: AppDatabase;
  let adminId: string;
  let wsId: string;

  beforeEach(async () => {
    db = createDatabase(':memory:');
    await runMigrations(db);
    const admin = await setupFirstAdmin(db, {
      name: 'Admin Phase 8',
      email: 'admin8@titiptrack.local',
      password: 'PasswordKuat123!',
    });
    adminId = admin.user.id;
    wsId = admin.user.workspaceId;
  });

  afterEach(() => {
    db.$client.close();
  });

  it('aggregates live dashboard KPIs and filtered operational/financial reports accurately', async () => {
    const product = await createProduct(db, wsId, adminId, {
      name: 'Kacang Disco',
      sku: 'KD-01',
      defaultSellingPrice: 20_000,
      defaultCommissionPercent: 10, // Net 18,000
      unit: 'pack',
    });

    const partnerA = await createPartner(db, wsId, adminId, {
      name: 'Toko A',
      whatsappNumber: '081111111111',
      address: '',
      notes: '',
    });
    const partnerB = await createPartner(db, wsId, adminId, {
      name: 'Toko B',
      whatsappNumber: '081222222222',
      address: '',
      notes: '',
    });

    for (const p of [partnerA, partnerB]) {
      await createAgreementVersion(db, wsId, adminId, {
        partnerId: p.id,
        effectiveFrom: '2026-12-01',
        effectiveUntil: null,
        paymentMode: 'PER_RECONCILIATION',
        returnTerms: 'Retur layak jual',
        damageResponsibility: 'PRODUCER',
        lossResponsibility: 'PARTNER',
        damageChargeValue: null,
        lossChargeValue: 15_000,
        notes: '',
      });
    }

    // Partner A: consign 20 on Dec 5, reconcile on Dec 10 (5 physical, 3 return, 1 damaged, 1 lost -> 10 sold)
    await createConsignment(db, wsId, adminId, {
      partnerId: partnerA.id,
      consignmentDate: '2026-12-05',
      notes: '',
      items: [{ productId: product.id, quantity: 20, lineNotes: '' }],
      confirmImmediately: true,
    });
    const recA = await createReconciliation(db, wsId, adminId, {
      partnerId: partnerA.id,
      periodStart: '2026-12-05',
      periodEnd: '2026-12-10',
      notes: '',
      items: [
        {
          productId: product.id,
          physicalRemaining: 5,
          returnedQuantity: 3,
          damagedQuantity: 1,
          lostQuantity: 1,
          returnCondition: 'Baik',
          lineNotes: '',
        },
      ],
      finalizeImmediately: true,
    });

    // Receive 3 returned units from Partner A
    await receiveReturn(db, wsId, adminId, recA.returns[0]!.id);

    // Invoice Partner A: 10 * 18,000 + 15,000 = 195,000; pay 100,000 -> 95,000 outstanding
    const invA = await createInvoice(db, wsId, adminId, {
      partnerId: partnerA.id,
      billingMode: 'PER_RECONCILIATION',
      reconciliationIds: [recA.reconciliation.id],
      issueDate: '2026-12-11',
      dueDate: '2026-12-18',
      notes: '',
      adjustments: [],
      issueImmediately: true,
    });
    await recordPayment(db, wsId, adminId, {
      partnerId: partnerA.id,
      paymentDate: '2026-12-12',
      amount: 100_000,
      paymentMethod: 'TRANSFER',
      reference: 'TRF-A',
      notes: '',
      allocations: [{ invoiceId: invA.invoice.id, allocatedAmount: 100_000 }],
    });

    // Partner B: consign 10 on Dec 16, reconcile on Dec 20 (4 physical, 2 return in transit -> 4 sold), NOT invoiced yet
    await createConsignment(db, wsId, adminId, {
      partnerId: partnerB.id,
      consignmentDate: '2026-12-16',
      notes: '',
      items: [{ productId: product.id, quantity: 10, lineNotes: '' }],
      confirmImmediately: true,
    });
    await createReconciliation(db, wsId, adminId, {
      partnerId: partnerB.id,
      periodStart: '2026-12-16',
      periodEnd: '2026-12-20',
      notes: '',
      items: [
        {
          productId: product.id,
          physicalRemaining: 4,
          returnedQuantity: 2,
          damagedQuantity: 0,
          lostQuantity: 0,
          returnCondition: 'Kemasan penyok',
          lineNotes: '',
        },
      ],
      finalizeImmediately: true,
    });

    // Also add a DRAFT consignment on Partner A to test draft count KPI
    await createConsignment(db, wsId, adminId, {
      partnerId: partnerA.id,
      consignmentDate: '2026-12-20',
      notes: '',
      items: [{ productId: product.id, quantity: 2, lineNotes: '' }],
      confirmImmediately: false,
    });

    // Verify Dashboard KPIs
    const dash = await getDashboardSummary(db, wsId);
    expect(dash.kpis.totalPartnerStockUnits).toBe(9); // 5 (A) + 4 (B)
    expect(dash.kpis.totalReturnTransitUnits).toBe(2); // 2 (B)
    expect(dash.kpis.activePartnersCount).toBe(2);
    expect(dash.kpis.activeProductsCount).toBe(1);
    expect(dash.kpis.pendingReturnsCount).toBe(1);
    expect(dash.kpis.unbilledFinalReconciliationsCount).toBe(1); // recB
    expect(dash.kpis.unbilledObligationTotal).toBe(72_000); // 4 * 18,000
    expect(dash.kpis.outstandingInvoicesCount).toBe(1);
    expect(dash.kpis.totalOutstandingAmount).toBe(95_000);
    expect(dash.kpis.draftConsignmentsCount).toBe(1);
    expect(dash.monthlyTrend).toHaveLength(6);
    const decPoint = dash.monthlyTrend.find((m) => m.month === '2026-12');
    expect(decPoint?.netSales).toBe(252_000);
    expect(decPoint?.paymentsReceived).toBe(100_000);
    expect(dash.topPartners).toHaveLength(2);
    expect(dash.topPartners[0]?.partnerName).toBe('Toko A');
    expect(dash.topPartners[0]?.partnerStockUnits).toBe(5);
    expect(dash.topPartners[0]?.outstandingAmount).toBe(95_000);
    expect(dash.recentPayments).toHaveLength(1);
    expect(dash.recentActivities.length).toBeGreaterThan(0);

    // Verify full report (all partners, all dates)
    const fullReport = await getOperationalFinancialReport(db, wsId);
    expect(fullReport.summary.consignedUnits).toBe(30); // excludes draft consignment
    expect(fullReport.summary.soldUnits).toBe(14);
    expect(fullReport.summary.returnedUnits).toBe(5);
    expect(fullReport.summary.returnsReceivedUnits).toBe(3);
    expect(fullReport.summary.damagedUnits).toBe(1);
    expect(fullReport.summary.lostUnits).toBe(1);
    expect(fullReport.summary.grossSales).toBe(280_000);
    expect(fullReport.summary.commissionTotal).toBe(28_000);
    expect(fullReport.summary.netSales).toBe(252_000);
    expect(fullReport.summary.damageLossCharges).toBe(15_000);
    expect(fullReport.summary.billedTotal).toBe(195_000);
    expect(fullReport.summary.paymentsReceived).toBe(100_000);
    expect(fullReport.summary.outstandingTotal).toBe(95_000);
    expect(fullReport.byPartner).toHaveLength(2);
    expect(fullReport.byProduct).toHaveLength(1);

    // Verify partner + date range filtering (only Partner A Dec 1-15)
    const filteredReport = await getOperationalFinancialReport(db, wsId, {
      partnerId: partnerA.id,
      dateFrom: '2026-12-01',
      dateTo: '2026-12-15',
    });
    expect(filteredReport.summary.consignedUnits).toBe(20);
    expect(filteredReport.summary.soldUnits).toBe(10);
    expect(filteredReport.summary.grossSales).toBe(200_000);
    expect(filteredReport.summary.billedTotal).toBe(195_000);
    expect(filteredReport.summary.paymentsReceived).toBe(100_000);
    expect(filteredReport.summary.outstandingTotal).toBe(95_000);
    expect(filteredReport.byPartner).toHaveLength(1);
    expect(filteredReport.byPartner[0]?.partnerName).toBe('Toko A');
  });
});
