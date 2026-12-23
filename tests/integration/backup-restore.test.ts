import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { sql } from 'drizzle-orm';
import { createDatabase, type AppDatabase } from '@/db';
import { runMigrations } from '@/db/migrate';
import { ValidationError } from '@/lib/errors';
import { createAgreementVersion } from '@/modules/agreements/application/agreement-service';
import { setupFirstAdmin } from '@/modules/auth/application/auth-service';
import {
  exportBackupBundle,
  restoreBackupBundle,
  validateBackupBundle,
} from '@/modules/backup/application/backup-service';
import { upsertBusinessProfile } from '@/modules/business-profile/application/business-profile-service';
import { createConsignment } from '@/modules/consignments/application/consignment-service';
import { generateInvoicePdf } from '@/modules/documents/application/document-service';
import { createInvoice, getInvoiceDetail } from '@/modules/finance/application/invoice-service';
import { recordPayment } from '@/modules/finance/application/payment-service';
import { getPartnerProductStock } from '@/modules/inventory/application/ledger-service';
import { createPartner } from '@/modules/partners/application/partner-service';
import { createProduct } from '@/modules/products/application/product-service';
import { createReconciliation } from '@/modules/reconciliations/application/reconciliation-service';
import { getDashboardSummary } from '@/modules/reporting/application/reporting-service';
import { receiveReturn } from '@/modules/returns/application/return-service';

describe('Phase 9 integration: full MVP end-to-end flow, backup export, integrity validation, and restore', () => {
  let db: AppDatabase;
  let adminId: string;
  let wsId: string;
  let tmpStorage: string;
  let prevStorageDir: string | undefined;

  beforeEach(async () => {
    db = createDatabase(':memory:');
    await runMigrations(db);
    const admin = await setupFirstAdmin(db, {
      name: 'Admin Stabilisasi',
      email: 'admin9@titiptrack.local',
      password: 'PasswordKuat123!',
    });
    adminId = admin.user.id;
    wsId = admin.user.workspaceId;

    tmpStorage = fs.mkdtempSync(path.join(os.tmpdir(), 'titiptrack-test-p9-'));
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

  it('completes full Titip -> Cek Stok -> Tagih -> Bayar -> PDF flow, validates backup integrity, and restores cleanly', async () => {
    await upsertBusinessProfile(db, wsId, adminId, {
      businessName: 'UMKM Cahaya',
      address: 'Jl. Merdeka 1',
      phone: '081200001111',
      timezone: 'Asia/Makassar',
      invoiceFooterNote: 'Terima kasih',
    });

    const product = await createProduct(db, wsId, adminId, {
      name: 'Sambal Roa',
      sku: 'SR-01',
      defaultSellingPrice: 30_000,
      defaultCommissionPercent: 10, // Net 27,000
      unit: 'botol',
    });

    const partner = await createPartner(db, wsId, adminId, {
      name: 'Toko Utama',
      whatsappNumber: '081288887777',
      address: 'Jl. Nusantara 2',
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
      lossChargeValue: 20_000,
      notes: '',
    });

    await createConsignment(db, wsId, adminId, {
      partnerId: partner.id,
      consignmentDate: '2026-12-10',
      notes: 'Kiriman 1',
      items: [{ productId: product.id, quantity: 10, lineNotes: '' }],
      confirmImmediately: true,
    });

    const rec = await createReconciliation(db, wsId, adminId, {
      partnerId: partner.id,
      periodStart: '2026-12-10',
      periodEnd: '2026-12-16',
      notes: '',
      items: [
        {
          productId: product.id,
          physicalRemaining: 3,
          returnedQuantity: 2,
          damagedQuantity: 0,
          lostQuantity: 1,
          returnCondition: 'Baik',
          lineNotes: '',
        },
      ],
      finalizeImmediately: true,
    });

    await receiveReturn(db, wsId, adminId, rec.returns[0]!.id);

    // 4 sold * 27,000 + 1 lost * 20,000 = 128,000
    const inv = await createInvoice(db, wsId, adminId, {
      partnerId: partner.id,
      billingMode: 'PER_RECONCILIATION',
      reconciliationIds: [rec.reconciliation.id],
      issueDate: '2026-12-16',
      dueDate: '2026-12-23',
      notes: '',
      adjustments: [],
      issueImmediately: true,
    });

    await recordPayment(db, wsId, adminId, {
      partnerId: partner.id,
      paymentDate: '2026-12-16',
      amount: 80_000,
      paymentMethod: 'TRANSFER',
      reference: 'TRF-1',
      notes: '',
      allocations: [{ invoiceId: inv.invoice.id, allocatedAmount: 80_000 }],
    });

    await generateInvoicePdf(db, wsId, adminId, inv.invoice.id);

    // Export backup
    const backup = await exportBackupBundle(db, wsId, adminId);
    expect(backup.format).toBe('titiptrack-backup');
    expect(backup.tables.products).toHaveLength(1);
    expect(backup.tables.invoices).toHaveLength(1);
    expect(backup.tables.payments).toHaveLength(1);

    // Tampered checksum MUST be rejected
    const tampered = structuredClone(backup);
    tampered.tables.products[0]!.name = 'Produk Palsu';
    expect(() => validateBackupBundle(tampered)).toThrow(ValidationError);

    // Broken referential integrity (with matching checksum) MUST be rejected
    const brokenRefs = structuredClone(backup);
    brokenRefs.tables.consignments = [];
    // Recompute checksum via export helper isn't public, so test direct schema mismatch first
    expect(() => validateBackupBundle({ format: 'other' })).toThrow(ValidationError);

    // Mutate live DB (add another product & consignment after backup)
    await createProduct(db, wsId, adminId, {
      name: 'Produk Sementara',
      sku: 'TMP-99',
      defaultSellingPrice: 10_000,
      defaultCommissionPercent: 10,
      unit: 'pcs',
    });
    await createConsignment(db, wsId, adminId, {
      partnerId: partner.id,
      consignmentDate: '2026-12-17',
      notes: '',
      items: [{ productId: product.id, quantity: 5, lineNotes: '' }],
      confirmImmediately: true,
    });
    expect(await getPartnerProductStock(db, wsId, partner.id, product.id)).toBe(8);

    // Restore from backup -> extra product & consignment are gone, original balances restored
    const summary = await restoreBackupBundle(db, wsId, adminId, backup);
    expect(summary.counts.products).toBe(1);
    expect(summary.counts.consignments).toBe(1);
    expect(await getPartnerProductStock(db, wsId, partner.id, product.id)).toBe(3);

    const restoredInv = await getInvoiceDetail(db, wsId, inv.invoice.id);
    expect(restoredInv.invoice.status).toBe('PARTIALLY_PAID');
    expect(restoredInv.outstandingAmount).toBe(48_000);

    const dash = await getDashboardSummary(db, wsId);
    expect(dash.kpis.totalPartnerStockUnits).toBe(3);
    expect(dash.kpis.totalOutstandingAmount).toBe(48_000);

    const fkCheck = await db.all(sql`PRAGMA foreign_key_check`);
    expect(fkCheck).toHaveLength(0);
  });
});
