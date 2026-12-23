import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import { createDatabase, type AppDatabase } from '@/db';
import { runMigrations } from '@/db/migrate';
import { auditLogs } from '@/db/schema';
import { ConflictError } from '@/lib/errors';
import { createAgreementVersion } from '@/modules/agreements/application/agreement-service';
import { setupFirstAdmin } from '@/modules/auth/application/auth-service';
import { upsertBusinessProfile } from '@/modules/business-profile/application/business-profile-service';
import { createConsignment } from '@/modules/consignments/application/consignment-service';
import {
  generateInvoicePdf,
  generateReconciliationPdf,
  listDocumentsForEntity,
  readDocumentFile,
} from '@/modules/documents/application/document-service';
import { createInvoice } from '@/modules/finance/application/invoice-service';
import { recordPayment } from '@/modules/finance/application/payment-service';
import { createPartner } from '@/modules/partners/application/partner-service';
import { createProduct } from '@/modules/products/application/product-service';
import { createReconciliation } from '@/modules/reconciliations/application/reconciliation-service';

describe('Phase 7 integration: versioned PDF generation, checksum verification, and history', () => {
  let db: AppDatabase;
  let adminId: string;
  let wsId: string;
  let tmpStorage: string;
  let prevStorageDir: string | undefined;

  beforeEach(async () => {
    db = createDatabase(':memory:');
    await runMigrations(db);
    const admin = await setupFirstAdmin(db, {
      name: 'Admin Phase 7',
      email: 'admin7@titiptrack.local',
      password: 'PasswordKuat123!',
    });
    adminId = admin.user.id;
    wsId = admin.user.workspaceId;

    tmpStorage = fs.mkdtempSync(path.join(os.tmpdir(), 'titiptrack-test-docs-'));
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

  it('generates consistent PDF documents from saved invoices and reconciliations with version tracking', async () => {
    await upsertBusinessProfile(db, wsId, adminId, {
      businessName: 'Kue Rumahan Makassar',
      address: 'Jl. Somba Opu No. 12',
      phone: '081122334455',
      timezone: 'Asia/Makassar',
      invoiceFooterNote: 'Transfer ke BCA 1234567890 a.n. Kue Rumahan',
    });

    const product = await createProduct(db, wsId, adminId, {
      name: 'Pie Susu',
      sku: 'PS-01',
      defaultSellingPrice: 10_000,
      defaultCommissionPercent: 20, // Net 8,000
      unit: 'box',
    });

    const partner = await createPartner(db, wsId, adminId, {
      name: 'Oleh-Oleh Nusantara',
      whatsappNumber: '081233334444',
      address: 'Jl. Pantai Losari 5',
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
      lossChargeValue: 7_000,
      notes: '',
    });

    await createConsignment(db, wsId, adminId, {
      partnerId: partner.id,
      consignmentDate: '2026-12-05',
      notes: '',
      items: [{ productId: product.id, quantity: 20, lineNotes: '' }],
      confirmImmediately: true,
    });

    const draftRec = await createReconciliation(db, wsId, adminId, {
      partnerId: partner.id,
      periodStart: '2026-12-05',
      periodEnd: '2026-12-15',
      notes: '',
      items: [
        {
          productId: product.id,
          physicalRemaining: 5,
          returnedQuantity: 0,
          damagedQuantity: 0,
          lostQuantity: 0,
          returnCondition: 'Baik',
          lineNotes: '',
        },
      ],
      finalizeImmediately: false,
    });

    // Draft reconciliation cannot generate PDF
    await expect(
      generateReconciliationPdf(db, wsId, adminId, draftRec.reconciliation.id)
    ).rejects.toThrow(ConflictError);

    const finalRec = await createReconciliation(db, wsId, adminId, {
      partnerId: partner.id,
      periodStart: '2026-12-05',
      periodEnd: '2026-12-15',
      notes: 'Rekonsiliasi tengah bulan',
      items: [
        {
          productId: product.id,
          physicalRemaining: 5,
          returnedQuantity: 2,
          damagedQuantity: 0,
          lostQuantity: 1,
          returnCondition: 'Baik',
          lineNotes: '',
        },
      ],
      finalizeImmediately: true,
    });

    const recPdf = await generateReconciliationPdf(db, wsId, adminId, finalRec.reconciliation.id);
    expect(recPdf.version).toBe(1);
    expect(recPdf.documentType).toBe('RECONCILIATION_PDF');

    const readRecPdf = await readDocumentFile(db, wsId, recPdf.id);
    const recPdfText = readRecPdf.buffer.toString('latin1');
    expect(recPdfText.startsWith('%PDF-1.4\n')).toBe(true);
    expect(recPdfText).toContain('Kue Rumahan Makassar');
    expect(recPdfText).toContain(finalRec.reconciliation.referenceNumber!);
    expect(recPdfText).toContain('Oleh-Oleh Nusantara');

    // Draft invoice cannot generate PDF
    const draftInv = await createInvoice(db, wsId, adminId, {
      partnerId: partner.id,
      billingMode: 'PER_RECONCILIATION',
      reconciliationIds: [finalRec.reconciliation.id],
      issueDate: '2026-12-16',
      dueDate: '2026-12-23',
      notes: 'Mohon transfer tepat waktu',
      adjustments: [],
      issueImmediately: false,
    });

    await expect(generateInvoicePdf(db, wsId, adminId, draftInv.invoice.id)).rejects.toThrow(
      ConflictError
    );

    // Issue invoice via payment-ready flow: void draft first, then issue directly
    // Actually we can issue directly via issueInvoice, let's test generating PDF on issued invoice
    const { issueInvoice } = await import('@/modules/finance/application/invoice-service');
    const issuedInv = await issueInvoice(db, wsId, adminId, draftInv.invoice.id);

    // Record partial payment (40,000 out of 12*8,000 + 7,000 = 103,000)
    await recordPayment(db, wsId, adminId, {
      partnerId: partner.id,
      paymentDate: '2026-12-16',
      amount: 40_000,
      paymentMethod: 'TRANSFER',
      reference: 'TRF-101',
      notes: '',
      allocations: [{ invoiceId: issuedInv.invoice.id, allocatedAmount: 40_000 }],
    });

    const invPdf1 = await generateInvoicePdf(db, wsId, adminId, issuedInv.invoice.id);
    expect(invPdf1.version).toBe(1);
    expect(invPdf1.documentType).toBe('INVOICE_PDF');

    const readInvPdf1 = await readDocumentFile(db, wsId, invPdf1.id);
    const actualChecksum = createHash('sha256').update(readInvPdf1.buffer).digest('hex');
    expect(actualChecksum).toBe(invPdf1.checksum);

    const invText = readInvPdf1.buffer.toString('latin1');
    expect(invText).toContain(issuedInv.invoice.invoiceNumber!);
    expect(invText).toContain('103.000');
    expect(invText).toContain('63.000');
    expect(invText).toContain('Transfer ke BCA 1234567890');

    // Second generation increments version to 2
    const invPdf2 = await generateInvoicePdf(db, wsId, adminId, issuedInv.invoice.id);
    expect(invPdf2.version).toBe(2);

    const history = await listDocumentsForEntity(db, wsId, 'invoices', issuedInv.invoice.id);
    expect(history.map((d) => d.version)).toEqual([2, 1]);

    const docAudits = await db
      .select()
      .from(auditLogs)
      .where(eq(auditLogs.entityType, 'documents'))
      .all();
    expect(docAudits).toHaveLength(3);
  });
});
