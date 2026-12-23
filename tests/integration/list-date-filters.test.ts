import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createDatabase, type AppDatabase } from '@/db';
import { runMigrations } from '@/db/migrate';
import { createAgreementVersion } from '@/modules/agreements/application/agreement-service';
import { setupFirstAdmin } from '@/modules/auth/application/auth-service';
import {
  createConsignment,
  listConsignments,
} from '@/modules/consignments/application/consignment-service';
import { createInvoice, listInvoices } from '@/modules/finance/application/invoice-service';
import { listPayments, recordPayment } from '@/modules/finance/application/payment-service';
import { createPartner } from '@/modules/partners/application/partner-service';
import { createProduct } from '@/modules/products/application/product-service';
import {
  createReconciliation,
  listReconciliations,
} from '@/modules/reconciliations/application/reconciliation-service';

describe('integration: date-range filtering across transaction lists', () => {
  let db: AppDatabase;

  beforeEach(async () => {
    db = createDatabase(':memory:');
    await runMigrations(db);
  });

  afterEach(() => {
    db.$client.close();
  });

  it('filters consignments, reconciliations, invoices, and payments by dateFrom/dateTo', async () => {
    const admin = await setupFirstAdmin(db, {
      name: 'Admin Filter',
      email: 'filter@titiptrack.local',
      password: 'PasswordKuat123!',
    });
    const wsId = admin.user.workspaceId;

    const product = await createProduct(db, wsId, admin.user.id, {
      name: 'Keripik Pisang',
      sku: 'KRP-01',
      defaultSellingPrice: 20_000,
      defaultCommissionPercent: 10,
      unit: 'pack',
    });

    const partner = await createPartner(db, wsId, admin.user.id, {
      name: 'Toko Sentosa',
      whatsappNumber: '081234567890',
      address: '',
      notes: '',
    });

    await createAgreementVersion(db, wsId, admin.user.id, {
      partnerId: partner.id,
      effectiveFrom: '2026-11-01',
      effectiveUntil: null,
      paymentMode: 'PER_RECONCILIATION',
      returnTerms: '',
      damageResponsibility: 'PRODUCER',
      lossResponsibility: 'PRODUCER',
      damageChargeValue: null,
      lossChargeValue: null,
      notes: '',
    });

    await createConsignment(db, wsId, admin.user.id, {
      partnerId: partner.id,
      consignmentDate: '2026-11-10',
      notes: 'Periode Nov',
      items: [{ productId: product.id, quantity: 10, lineNotes: '' }],
      confirmImmediately: true,
    });
    await createConsignment(db, wsId, admin.user.id, {
      partnerId: partner.id,
      consignmentDate: '2026-12-10',
      notes: 'Periode Des',
      items: [{ productId: product.id, quantity: 10, lineNotes: '' }],
      confirmImmediately: true,
    });

    expect(await listConsignments(db, wsId, { dateFrom: '2026-12-01', dateTo: '2026-12-31' })).toHaveLength(1);
    expect(await listConsignments(db, wsId, { dateFrom: '2026-11-01', dateTo: '2026-12-31' })).toHaveLength(2);

    const recNov = await createReconciliation(db, wsId, admin.user.id, {
      partnerId: partner.id,
      periodStart: '2026-11-10',
      periodEnd: '2026-11-20',
      notes: '',
      items: [
        {
          productId: product.id,
          physicalRemaining: 15,
          returnedQuantity: 0,
          damagedQuantity: 0,
          lostQuantity: 0,
          returnCondition: '',
          lineNotes: '',
        },
      ],
      finalizeImmediately: true,
    });
    const recDes = await createReconciliation(db, wsId, admin.user.id, {
      partnerId: partner.id,
      periodStart: '2026-12-10',
      periodEnd: '2026-12-18',
      notes: '',
      items: [
        {
          productId: product.id,
          physicalRemaining: 10,
          returnedQuantity: 0,
          damagedQuantity: 0,
          lostQuantity: 0,
          returnCondition: '',
          lineNotes: '',
        },
      ],
      finalizeImmediately: true,
    });

    expect(await listReconciliations(db, wsId, { dateFrom: '2026-12-01', dateTo: '2026-12-31' })).toHaveLength(1);

    const invNov = await createInvoice(db, wsId, admin.user.id, {
      partnerId: partner.id,
      billingMode: 'PER_RECONCILIATION',
      reconciliationIds: [recNov.reconciliation.id],
      issueDate: '2026-11-25',
      dueDate: null,
      notes: '',
      adjustments: [],
      issueImmediately: true,
    });
    const invDes = await createInvoice(db, wsId, admin.user.id, {
      partnerId: partner.id,
      billingMode: 'PER_RECONCILIATION',
      reconciliationIds: [recDes.reconciliation.id],
      issueDate: '2026-12-19',
      dueDate: null,
      notes: '',
      adjustments: [],
      issueImmediately: true,
    });

    expect(await listInvoices(db, wsId, { dateFrom: '2026-12-01', dateTo: '2026-12-31' })).toHaveLength(1);

    await recordPayment(db, wsId, admin.user.id, {
      partnerId: partner.id,
      paymentDate: '2026-11-26',
      amount: 10_000,
      paymentMethod: 'CASH',
      reference: '',
      notes: '',
      allocations: [{ invoiceId: invNov.invoice.id, allocatedAmount: 10_000 }],
    });
    await recordPayment(db, wsId, admin.user.id, {
      partnerId: partner.id,
      paymentDate: '2026-12-20',
      amount: 10_000,
      paymentMethod: 'TRANSFER',
      reference: '',
      notes: '',
      allocations: [{ invoiceId: invDes.invoice.id, allocatedAmount: 10_000 }],
    });

    const decPayments = await listPayments(db, wsId, { dateFrom: '2026-12-01', dateTo: '2026-12-31' });
    expect(decPayments).toHaveLength(1);
    expect(decPayments[0]?.paymentDate).toBe('2026-12-20');
  });
});
