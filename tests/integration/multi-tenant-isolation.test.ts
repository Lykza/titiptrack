import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createDatabase, type AppDatabase } from '@/db';
import { runMigrations } from '@/db/migrate';
import { ConflictError, ForbiddenError, NotFoundError } from '@/lib/errors';
import { createAgreementVersion, listAgreements } from '@/modules/agreements/application/agreement-service';
import {
  loginOrProvisionGoogleAdmin,
  registerUser,
} from '@/modules/auth/application/auth-service';
import {
  exportBackupBundle,
  restoreBackupBundle,
} from '@/modules/backup/application/backup-service';
import {
  createConsignment,
  getConsignmentDetail,
  listConsignments,
} from '@/modules/consignments/application/consignment-service';
import {
  generateInvoicePdf,
  readDocumentFile,
} from '@/modules/documents/application/document-service';
import {
  createInvoice,
  getInvoiceDetail,
  listInvoices,
  voidInvoice,
} from '@/modules/finance/application/invoice-service';
import {
  listPayments,
  recordPayment,
  reversePayment,
} from '@/modules/finance/application/payment-service';
import { getInventoryPositions } from '@/modules/inventory/application/inventory-service';
import {
  createPartner,
  getPartnerDetail,
  listPartners,
} from '@/modules/partners/application/partner-service';
import {
  createProduct,
  deleteProduct,
  listProducts,
  updateProduct,
} from '@/modules/products/application/product-service';
import {
  createReconciliation,
  getReconciliationDetail,
  listReconciliations,
} from '@/modules/reconciliations/application/reconciliation-service';
import {
  getDashboardSummary,
  getOperationalFinancialReport,
} from '@/modules/reporting/application/reporting-service';
import { listReturns } from '@/modules/returns/application/return-service';

describe('Multi-tenant SaaS isolation & public self-registration', () => {
  let db: AppDatabase;
  let tmpStorage: string;
  let prevStorageDir: string | undefined;

  beforeEach(async () => {
    db = createDatabase(':memory:');
    await runMigrations(db);
    tmpStorage = fs.mkdtempSync(path.join(os.tmpdir(), 'titiptrack-mt-'));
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

  it('allows public self-registration (email + Google), isolates all data/numbering, and scopes backup/restore strictly per workspace', async () => {
    // 1. UMKM A registers publicly via Email & Password
    const umkmA = await registerUser(db, {
      name: 'UMKM Keripik Makassar',
      email: 'owner.a@umkm.id',
      password: 'PasswordKuatA123!',
    });

    // Duplicate email rejected
    await expect(
      registerUser(db, {
        name: 'Duplikat',
        email: 'OWNER.A@umkm.id',
        password: 'PasswordKuatA123!',
      })
    ).rejects.toThrow(ConflictError);

    // 2. UMKM B registers publicly via Google Sign-In when ALLOWED_ADMIN_EMAILS is empty
    const umkmB = await loginOrProvisionGoogleAdmin(db, {
      email: 'owner.b@gmail.com',
      name: 'UMKM Bolu Bandung',
      allowedAdminEmails: [],
    });

    expect(umkmA.user.workspaceId).toBeTruthy();
    expect(umkmB.user.workspaceId).toBeTruthy();
    expect(umkmA.user.workspaceId).not.toBe(umkmB.user.workspaceId);

    // Optional ALLOWED_ADMIN_EMAILS lockdown still blocks non-whitelisted Google accounts when set
    await expect(
      loginOrProvisionGoogleAdmin(db, {
        email: 'blocked@gmail.com',
        name: 'Blocked User',
        allowedAdminEmails: ['owner.a@umkm.id'],
      })
    ).rejects.toThrow(ForbiddenError);

    const wsA = umkmA.user.workspaceId;
    const userA = umkmA.user.id;
    const wsB = umkmB.user.workspaceId;
    const userB = umkmB.user.id;

    // 3. Both workspaces create identical SKU and run full transaction flow -> independent numbering
    const prodA = await createProduct(db, wsA, userA, {
      name: 'Keripik Pisang A',
      sku: 'KRP-01',
      defaultSellingPrice: 20_000,
      defaultCommissionPercent: 10,
      unit: 'pack',
    });
    const prodB = await createProduct(db, wsB, userB, {
      name: 'Bolu Susu B',
      sku: 'KRP-01', // Same SKU allowed in another workspace
      defaultSellingPrice: 30_000,
      defaultCommissionPercent: 15,
      unit: 'box',
    });

    const partnerA = await createPartner(db, wsA, userA, {
      name: 'Toko Mitra A',
      whatsappNumber: '081111111111',
      address: 'Makassar',
      notes: '',
    });
    const partnerB = await createPartner(db, wsB, userB, {
      name: 'Toko Mitra B',
      whatsappNumber: '082222222222',
      address: 'Bandung',
      notes: '',
    });

    await createAgreementVersion(db, wsA, userA, {
      partnerId: partnerA.id,
      effectiveFrom: '2026-12-01',
      effectiveUntil: null,
      paymentMode: 'PER_RECONCILIATION',
      returnTerms: 'Retur H-2',
      damageResponsibility: 'PRODUCER',
      lossResponsibility: 'PRODUCER',
      damageChargeValue: null,
      lossChargeValue: null,
      notes: '',
    });
    await createAgreementVersion(db, wsB, userB, {
      partnerId: partnerB.id,
      effectiveFrom: '2026-12-01',
      effectiveUntil: null,
      paymentMode: 'PER_RECONCILIATION',
      returnTerms: 'Retur H-2',
      damageResponsibility: 'PRODUCER',
      lossResponsibility: 'PRODUCER',
      damageChargeValue: null,
      lossChargeValue: null,
      notes: '',
    });

    const consA = await createConsignment(db, wsA, userA, {
      partnerId: partnerA.id,
      consignmentDate: '2026-12-05',
      notes: 'Kiriman A',
      items: [{ productId: prodA.id, quantity: 10, lineNotes: '' }],
      confirmImmediately: true,
    });
    const consB = await createConsignment(db, wsB, userB, {
      partnerId: partnerB.id,
      consignmentDate: '2026-12-05',
      notes: 'Kiriman B',
      items: [{ productId: prodB.id, quantity: 20, lineNotes: '' }],
      confirmImmediately: true,
    });
    // Independent document sequences per workspace
    expect(consA.consignment.referenceNumber).toMatch(/^TTP-\d{6}-0001$/);
    expect(consB.consignment.referenceNumber).toMatch(/^TTP-\d{6}-0001$/);

    const recA = await createReconciliation(db, wsA, userA, {
      partnerId: partnerA.id,
      periodStart: '2026-12-05',
      periodEnd: '2026-12-10',
      notes: '',
      items: [
        {
          productId: prodA.id,
          physicalRemaining: 4,
          returnedQuantity: 1,
          damagedQuantity: 0,
          lostQuantity: 0,
          returnCondition: 'Baik',
          lineNotes: '',
        },
      ],
      finalizeImmediately: true,
    });
    const recB = await createReconciliation(db, wsB, userB, {
      partnerId: partnerB.id,
      periodStart: '2026-12-05',
      periodEnd: '2026-12-10',
      notes: '',
      items: [
        {
          productId: prodB.id,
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
    expect(recA.reconciliation.referenceNumber).toMatch(/^REK-\d{6}-0001$/);
    expect(recB.reconciliation.referenceNumber).toMatch(/^REK-\d{6}-0001$/);

    const invA = await createInvoice(db, wsA, userA, {
      partnerId: partnerA.id,
      billingMode: 'PER_RECONCILIATION',
      reconciliationIds: [recA.reconciliation.id],
      issueDate: '2026-12-11',
      dueDate: null,
      notes: '',
      adjustments: [],
      issueImmediately: true,
    });
    const invB = await createInvoice(db, wsB, userB, {
      partnerId: partnerB.id,
      billingMode: 'PER_RECONCILIATION',
      reconciliationIds: [recB.reconciliation.id],
      issueDate: '2026-12-11',
      dueDate: null,
      notes: '',
      adjustments: [],
      issueImmediately: true,
    });
    expect(invA.invoice.invoiceNumber).toMatch(/^INV-\d{6}-0001$/);
    expect(invB.invoice.invoiceNumber).toMatch(/^INV-\d{6}-0001$/);

    const payA = await recordPayment(db, wsA, userA, {
      partnerId: partnerA.id,
      paymentDate: '2026-12-12',
      amount: 50_000,
      paymentMethod: 'TRANSFER',
      reference: 'A-1',
      notes: '',
      allocations: [{ invoiceId: invA.invoice.id, allocatedAmount: 50_000 }],
    });
    const docA = await generateInvoicePdf(db, wsA, userA, invA.invoice.id);

    // 4. Verify list & report isolation for Workspace B
    expect((await listProducts(db, wsB)).map((p) => p.id)).toEqual([prodB.id]);
    expect((await listPartners(db, wsB)).map((p) => p.id)).toEqual([partnerB.id]);
    expect(await listAgreements(db, wsB)).toHaveLength(1);
    expect((await listConsignments(db, wsB)).map((c) => c.id)).toEqual([consB.consignment.id]);
    expect((await listReconciliations(db, wsB)).map((r) => r.id)).toEqual([recB.reconciliation.id]);
    expect(await listReturns(db, wsB)).toHaveLength(0); // Only UMKM A had a return
    expect((await listInvoices(db, wsB)).map((i) => i.id)).toEqual([invB.invoice.id]);
    expect(await listPayments(db, wsB)).toHaveLength(0);

    const posB = await getInventoryPositions(db, wsB);
    expect(posB.totals.totalPartnerUnits).toBe(10);
    expect(posB.totals.totalReturnTransitUnits).toBe(0);

    const dashB = await getDashboardSummary(db, wsB);
    expect(dashB.kpis.totalPartnerStockUnits).toBe(10);
    expect(dashB.kpis.pendingReturnsCount).toBe(0);

    const reportB = await getOperationalFinancialReport(db, wsB);
    expect(reportB.summary.soldUnits).toBe(10);
    expect(reportB.summary.paymentsReceived).toBe(0);

    // 5. Verify direct cross-tenant ID access throws NotFoundError
    await expect(getPartnerDetail(db, wsB, partnerA.id)).rejects.toThrow(NotFoundError);
    await expect(getConsignmentDetail(db, wsB, consA.consignment.id)).rejects.toThrow(NotFoundError);
    await expect(getReconciliationDetail(db, wsB, recA.reconciliation.id)).rejects.toThrow(NotFoundError);
    await expect(getInvoiceDetail(db, wsB, invA.invoice.id)).rejects.toThrow(NotFoundError);
    await expect(readDocumentFile(db, wsB, docA.id)).rejects.toThrow(NotFoundError);
    await expect(
      updateProduct(db, wsB, userB, prodA.id, {
        name: 'Hack',
        sku: 'HACK',
        defaultSellingPrice: 1000,
        defaultCommissionPercent: 5,
        unit: 'pcs',
      })
    ).rejects.toThrow(NotFoundError);
    await expect(deleteProduct(db, wsB, userB, prodA.id)).rejects.toThrow(NotFoundError);
    await expect(
      voidInvoice(db, wsB, userB, invA.invoice.id, { reason: 'Cross-tenant attempt' })
    ).rejects.toThrow(NotFoundError);
    await expect(
      reversePayment(db, wsB, userB, payA.id, { reason: 'Cross-tenant attempt' })
    ).rejects.toThrow(NotFoundError);

    // 6. Backup & Restore isolation: UMKM B restores its backup -> UMKM A stays 100% untouched
    const backupB = await exportBackupBundle(db, wsB, userB);
    expect(backupB.tables.products).toHaveLength(1);
    expect(backupB.tables.products[0]?.id).toBe(prodB.id);
    expect(backupB.tables.partners).toHaveLength(1);

    // Mutate UMKM B after backup
    await createProduct(db, wsB, userB, {
      name: 'Produk Sementara B',
      sku: 'TMP-B',
      defaultSellingPrice: 5_000,
      defaultCommissionPercent: 10,
      unit: 'pcs',
    });
    expect(await listProducts(db, wsB)).toHaveLength(2);

    // Restore UMKM B
    await restoreBackupBundle(db, wsB, userB, backupB);
    expect(await listProducts(db, wsB)).toHaveLength(1);

    // Verify UMKM A is completely intact
    expect(await listProducts(db, wsA)).toHaveLength(1);
    expect((await getInvoiceDetail(db, wsA, invA.invoice.id)).paidAmount).toBe(50_000);
    expect((await getDashboardSummary(db, wsA)).kpis.totalPartnerStockUnits).toBe(4);
  });
});
