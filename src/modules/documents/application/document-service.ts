import fs from 'node:fs';
import path from 'node:path';
import { createHash, randomUUID } from 'node:crypto';
import { and, desc, eq } from 'drizzle-orm';
import { isRemoteDatabaseInstance, runWriteTransaction, type AppDatabase } from '@/db';
import { documents, type DocumentRecord } from '@/db/schema';
import { formatBusinessDate, formatBusinessDateTime, nowUtcIso } from '@/lib/date';
import { getAppEnv } from '@/lib/env';
import { ConflictError, NotFoundError } from '@/lib/errors';
import { formatBps, formatIdr, formatQuantity } from '@/lib/money';
import { recordAudit } from '@/modules/audit/application/audit-service';
import { getBusinessProfile } from '@/modules/business-profile/application/business-profile-service';
import { getInvoiceDetail } from '@/modules/finance/application/invoice-service';
import { getReconciliationDetail } from '@/modules/reconciliations/application/reconciliation-service';
import {
  PDF_CONTENT_WIDTH,
  PDF_LEFT,
  PDF_RIGHT,
  PdfDocumentBuilder,
  wrapPdfText,
} from '../infrastructure/pdf-writer';

export type DocumentEntityType = DocumentRecord['entityType'];

function isPathInsideRoot(root: string, target: string): boolean {
  const relative = path.relative(root, target);
  return relative !== '' && !relative.startsWith('..') && !path.isAbsolute(relative);
}

function shouldUseLocalDisk(db: AppDatabase): boolean {
  const env = getAppEnv();
  return !env.isRemoteDatabase && !isRemoteDatabaseInstance(db);
}

function idrText(amount: number): string {
  return formatIdr(amount).replace(/\u00A0/g, ' ');
}

function renderBusinessHeader(
  pdf: PdfDocumentBuilder,
  business: { businessName: string; address: string; phone: string },
  title: string,
  subtitle: string
) {
  const name = business.businessName || 'TitipTrack';
  pdf.drawText(PDF_LEFT, pdf.y, name, { size: 15, bold: true });
  pdf.drawRightText(PDF_RIGHT, pdf.y, title, { size: 14, bold: true });
  pdf.y -= 16;

  if (business.address) {
    pdf.drawText(PDF_LEFT, pdf.y, business.address, { size: 8.5, gray: 0.35 });
  }
  pdf.drawRightText(PDF_RIGHT, pdf.y, subtitle, { size: 9.5, bold: true, gray: 0.25 });
  pdf.y -= 12;

  if (business.phone) {
    pdf.drawText(PDF_LEFT, pdf.y, `Telp/WA: ${business.phone}`, { size: 8.5, gray: 0.35 });
  }
  pdf.y -= 10;
  pdf.drawLine(PDF_LEFT, pdf.y, PDF_RIGHT, pdf.y, 0.75, 1);
  pdf.y -= 16;
}

function buildInvoicePdfBuffer(params: {
  business: { businessName: string; address: string; phone: string; invoiceFooterNote: string };
  detail: Awaited<ReturnType<typeof getInvoiceDetail>>;
  version: number;
}): Buffer {
  const { business, detail, version } = params;
  const { invoice, partner, items, linkedReconciliations, paidAmount, outstandingAmount } = detail;

  const pdf = new PdfDocumentBuilder();
  const invNo = invoice.invoiceNumber ?? invoice.id;
  const statusMap: Record<string, string> = {
    ISSUED: 'BELUM DIBAYAR',
    PARTIALLY_PAID: 'DIBAYAR SEBAGIAN',
    PAID: 'LUNAS',
    VOIDED: 'DIBATALKAN (VOID)',
  };

  renderBusinessHeader(
    pdf,
    business,
    'TAGIHAN KONSINYASI',
    `${invNo} (v${version})`
  );

  // Meta & Partner block
  const startY = pdf.y;
  pdf.drawText(PDF_LEFT, pdf.y, 'KEPADA TOKO MITRA:', { size: 8, bold: true, gray: 0.4 });
  pdf.drawRightText(PDF_RIGHT, pdf.y, `Status: ${statusMap[invoice.status] ?? invoice.status}`, {
    size: 9,
    bold: true,
  });
  pdf.y -= 13;

  pdf.drawText(PDF_LEFT, pdf.y, partner.name, { size: 10.5, bold: true });
  pdf.drawRightText(PDF_RIGHT, pdf.y, `Tanggal Terbit: ${formatBusinessDate(invoice.issueDate)}`, {
    size: 9,
  });
  pdf.y -= 12;

  if (partner.address) {
    pdf.drawText(PDF_LEFT, pdf.y, partner.address, { size: 8.5, gray: 0.3 });
  }
  if (invoice.dueDate) {
    pdf.drawRightText(PDF_RIGHT, pdf.y, `Jatuh Tempo: ${formatBusinessDate(invoice.dueDate)}`, {
      size: 9,
    });
  }
  pdf.y -= 12;
  pdf.drawText(PDF_LEFT, pdf.y, `WhatsApp: +${partner.whatsappNumber}`, { size: 8.5, gray: 0.3 });
  const recRefs = linkedReconciliations.map((r) => r.referenceNumber ?? r.id).join(', ');
  if (recRefs) {
    pdf.drawRightText(PDF_RIGHT, pdf.y, `Rekonsiliasi: ${recRefs}`, { size: 8.5, gray: 0.3 });
  }
  pdf.y = Math.min(pdf.y, startY - 56) - 10;

  if (invoice.status === 'VOIDED' && invoice.voidReason) {
    pdf.drawRect(PDF_LEFT, pdf.y - 14, PDF_CONTENT_WIDTH, 18, 0.94);
    pdf.drawText(PDF_LEFT + 6, pdf.y - 9, `DIBATALKAN (VOID): ${invoice.voidReason}`, {
      size: 8.5,
      bold: true,
    });
    pdf.y -= 26;
  }

  // Table header
  pdf.ensureSpace(36);
  pdf.drawRect(PDF_LEFT, pdf.y - 14, PDF_CONTENT_WIDTH, 18, 0.94);
  pdf.drawText(PDF_LEFT + 6, pdf.y - 9, 'Deskripsi Item', { size: 8.5, bold: true });
  pdf.drawRightText(PDF_RIGHT - 165, pdf.y - 9, 'Qty', { size: 8.5, bold: true });
  pdf.drawRightText(PDF_RIGHT - 85, pdf.y - 9, 'Satuan', { size: 8.5, bold: true });
  pdf.drawRightText(PDF_RIGHT - 6, pdf.y - 9, 'Jumlah', { size: 8.5, bold: true });
  pdf.y -= 22;

  for (const item of items) {
    const descLines = wrapPdfText(item.description, PDF_CONTENT_WIDTH - 235, 8.5, false);
    const rowHeight = Math.max(16, descLines.length * 11 + 5);
    pdf.ensureSpace(rowHeight + 4);

    const rowTopY = pdf.y;
    descLines.forEach((line, idx) => {
      pdf.drawText(PDF_LEFT + 6, rowTopY - idx * 11, line, { size: 8.5 });
    });
    pdf.drawRightText(PDF_RIGHT - 165, rowTopY, formatQuantity(item.quantity), { size: 8.5 });
    pdf.drawRightText(PDF_RIGHT - 85, rowTopY, idrText(item.unitValue), { size: 8.5 });
    pdf.drawRightText(PDF_RIGHT - 6, rowTopY, idrText(item.lineAmount), { size: 8.5, bold: true });

    pdf.y -= rowHeight;
    pdf.drawLine(PDF_LEFT, pdf.y + 4, PDF_RIGHT, pdf.y + 4, 0.9, 0.5);
  }

  pdf.y -= 10;
  pdf.ensureSpace(110);

  const summaryX = PDF_RIGHT - 220;
  const drawSummaryRow = (label: string, value: string, bold = false) => {
    pdf.drawText(summaryX, pdf.y, label, { size: bold ? 10 : 9, bold });
    pdf.drawRightText(PDF_RIGHT - 6, pdf.y, value, { size: bold ? 10 : 9, bold });
    pdf.y -= 14;
  };

  drawSummaryRow('Penjualan Kotor', idrText(invoice.subtotalSales));
  drawSummaryRow('Komisi Mitra', `- ${idrText(invoice.commissionTotal)}`);
  if (invoice.additionalCharges > 0) {
    drawSummaryRow('Tanggungan Rusak/Hilang', `+ ${idrText(invoice.additionalCharges)}`);
  }
  if (invoice.adjustments !== 0) {
    drawSummaryRow('Penyesuaian', idrText(invoice.adjustments));
  }
  pdf.drawLine(summaryX, pdf.y + 6, PDF_RIGHT, pdf.y + 6, 0.7, 0.75);
  pdf.y -= 4;
  drawSummaryRow('TOTAL TAGIHAN', idrText(invoice.totalAmount), true);
  drawSummaryRow('Sudah Dibayar', `- ${idrText(paidAmount)}`);
  drawSummaryRow('SISA TAGIHAN', idrText(outstandingAmount), true);

  if (invoice.notes) {
    pdf.y -= 6;
    pdf.drawText(PDF_LEFT, pdf.y, 'Catatan:', { size: 8.5, bold: true });
    pdf.y -= 12;
    pdf.drawWrappedText(PDF_LEFT, invoice.notes, PDF_CONTENT_WIDTH, { size: 8.5, gray: 0.25 });
  }

  if (business.invoiceFooterNote) {
    pdf.y -= 6;
    pdf.drawWrappedText(PDF_LEFT, business.invoiceFooterNote, PDF_CONTENT_WIDTH, {
      size: 8.5,
      gray: 0.35,
    });
  }

  return pdf.build(`Dokumen ${invNo} v${version} - Dicetak ${formatBusinessDateTime(nowUtcIso())}`);
}

function buildReconciliationPdfBuffer(params: {
  business: { businessName: string; address: string; phone: string };
  detail: Awaited<ReturnType<typeof getReconciliationDetail>>;
  version: number;
}): Buffer {
  const { business, detail, version } = params;
  const { reconciliation, partner, items, totals } = detail;

  const pdf = new PdfDocumentBuilder();
  const recNo = reconciliation.referenceNumber ?? reconciliation.id;

  renderBusinessHeader(
    pdf,
    business,
    'RINGKASAN REKONSILIASI',
    `${recNo} (v${version})`
  );

  pdf.drawText(PDF_LEFT, pdf.y, `Toko Mitra: ${partner.name}`, { size: 10, bold: true });
  pdf.drawRightText(
    PDF_RIGHT,
    pdf.y,
    `Periode: ${formatBusinessDate(reconciliation.periodStart)} - ${formatBusinessDate(reconciliation.periodEnd)}`,
    { size: 9 }
  );
  pdf.y -= 13;
  pdf.drawText(PDF_LEFT, pdf.y, `WhatsApp: +${partner.whatsappNumber}`, { size: 8.5, gray: 0.3 });
  pdf.drawRightText(
    PDF_RIGHT,
    pdf.y,
    `Status: ${reconciliation.status === 'REVERSED' ? 'DIBALIKKAN' : 'FINAL'}`,
    { size: 9, bold: true }
  );
  pdf.y -= 16;

  if (reconciliation.status === 'REVERSED' && reconciliation.reversalReason) {
    pdf.drawRect(PDF_LEFT, pdf.y - 14, PDF_CONTENT_WIDTH, 18, 0.94);
    pdf.drawText(PDF_LEFT + 6, pdf.y - 9, `DIBALIKKAN: ${reconciliation.reversalReason}`, {
      size: 8.5,
      bold: true,
    });
    pdf.y -= 24;
  }

  // Table header
  pdf.ensureSpace(36);
  pdf.drawRect(PDF_LEFT, pdf.y - 14, PDF_CONTENT_WIDTH, 18, 0.94);
  pdf.drawText(PDF_LEFT + 6, pdf.y - 9, 'Produk', { size: 8, bold: true });
  pdf.drawRightText(PDF_RIGHT - 285, pdf.y - 9, 'Tersedia', { size: 8, bold: true });
  pdf.drawRightText(PDF_RIGHT - 235, pdf.y - 9, 'Sisa', { size: 8, bold: true });
  pdf.drawRightText(PDF_RIGHT - 185, pdf.y - 9, 'Retur', { size: 8, bold: true });
  pdf.drawRightText(PDF_RIGHT - 135, pdf.y - 9, 'Rsk/Hlg', { size: 8, bold: true });
  pdf.drawRightText(PDF_RIGHT - 85, pdf.y - 9, 'Terjual', { size: 8, bold: true });
  pdf.drawRightText(PDF_RIGHT - 6, pdf.y - 9, 'Kewajiban', { size: 8, bold: true });
  pdf.y -= 22;

  for (const item of items) {
    const prodLines = wrapPdfText(
      `${item.productName} (${idrText(item.sellingPriceSnapshot)}, komisi ${formatBps(item.commissionBpsSnapshot)})`,
      PDF_CONTENT_WIDTH - 320,
      8,
      false
    );
    const rowHeight = Math.max(16, prodLines.length * 10 + 6);
    pdf.ensureSpace(rowHeight + 4);

    const rowTopY = pdf.y;
    prodLines.forEach((line, idx) => {
      pdf.drawText(PDF_LEFT + 6, rowTopY - idx * 10, line, { size: 8 });
    });
    pdf.drawRightText(PDF_RIGHT - 285, rowTopY, formatQuantity(item.availableQuantity), {
      size: 8,
    });
    pdf.drawRightText(PDF_RIGHT - 235, rowTopY, formatQuantity(item.physicalRemaining), {
      size: 8,
    });
    pdf.drawRightText(PDF_RIGHT - 185, rowTopY, formatQuantity(item.returnedQuantity), {
      size: 8,
    });
    pdf.drawRightText(
      PDF_RIGHT - 135,
      rowTopY,
      `${formatQuantity(item.damagedQuantity)}/${formatQuantity(item.lostQuantity)}`,
      { size: 8 }
    );
    pdf.drawRightText(PDF_RIGHT - 85, rowTopY, formatQuantity(item.soldQuantity), {
      size: 8,
      bold: true,
    });
    pdf.drawRightText(PDF_RIGHT - 6, rowTopY, idrText(item.totalObligation), {
      size: 8,
      bold: true,
    });

    pdf.y -= rowHeight;
    pdf.drawLine(PDF_LEFT, pdf.y + 4, PDF_RIGHT, pdf.y + 4, 0.9, 0.5);
  }

  pdf.y -= 10;
  pdf.ensureSpace(100);
  const summaryX = PDF_RIGHT - 230;
  const drawSummaryRow = (label: string, value: string, bold = false) => {
    pdf.drawText(summaryX, pdf.y, label, { size: bold ? 10 : 9, bold });
    pdf.drawRightText(PDF_RIGHT - 6, pdf.y, value, { size: bold ? 10 : 9, bold });
    pdf.y -= 14;
  };

  drawSummaryRow(
    `Penjualan Kotor (${formatQuantity(totals.totalSoldQuantity)} unit)`,
    idrText(totals.totalGrossSales)
  );
  drawSummaryRow('Komisi Mitra', `- ${idrText(totals.totalCommissionAmount)}`);
  drawSummaryRow('Penjualan Bersih', idrText(totals.totalNetSales));
  if (totals.totalDamageCharge + totals.totalLossCharge > 0) {
    drawSummaryRow(
      'Tanggungan Rusak/Hilang',
      `+ ${idrText(totals.totalDamageCharge + totals.totalLossCharge)}`
    );
  }
  pdf.drawLine(summaryX, pdf.y + 6, PDF_RIGHT, pdf.y + 6, 0.7, 0.75);
  pdf.y -= 4;
  drawSummaryRow('TOTAL KEWAJIBAN', idrText(totals.totalObligation), true);

  if (reconciliation.notes) {
    pdf.y -= 6;
    pdf.drawText(PDF_LEFT, pdf.y, 'Catatan:', { size: 8.5, bold: true });
    pdf.y -= 12;
    pdf.drawWrappedText(PDF_LEFT, reconciliation.notes, PDF_CONTENT_WIDTH, {
      size: 8.5,
      gray: 0.25,
    });
  }

  return pdf.build(`Dokumen ${recNo} v${version} - Dicetak ${formatBusinessDateTime(nowUtcIso())}`);
}

export async function listDocumentsForEntity(
  db: AppDatabase,
  workspaceId: string,
  entityType: DocumentEntityType,
  entityId: string
): Promise<DocumentRecord[]> {
  return db
    .select()
    .from(documents)
    .where(
      and(
        eq(documents.workspaceId, workspaceId),
        eq(documents.entityType, entityType),
        eq(documents.entityId, entityId)
      )
    )
    .orderBy(desc(documents.version))
    .all();
}

export async function generateInvoicePdf(
  db: AppDatabase,
  workspaceId: string,
  userId: string,
  invoiceId: string
): Promise<DocumentRecord> {
  const [detail, business] = await Promise.all([
    getInvoiceDetail(db, workspaceId, invoiceId),
    getBusinessProfile(db, workspaceId),
  ]);

  if (detail.invoice.status === 'DRAFT') {
    throw new ConflictError(
      'PDF hanya dapat dibuat untuk tagihan yang sudah diterbitkan (bukan Draft).'
    );
  }

  const existingDocs = await listDocumentsForEntity(db, workspaceId, 'invoices', invoiceId);
  const nextVersion = existingDocs.length > 0 ? existingDocs[0].version + 1 : 1;

  const pdfBuffer = buildInvoicePdfBuffer({ business, detail, version: nextVersion });
  const checksum = createHash('sha256').update(pdfBuffer).digest('hex');

  const safeRef = (detail.invoice.invoiceNumber ?? invoiceId).replace(/[^A-Za-z0-9_-]/g, '_');
  const fileName = `${safeRef}-v${nextVersion}.pdf`;
  const relativePath = `documents/${workspaceId}/invoices/${invoiceId}-v${nextVersion}.pdf`;

  if (shouldUseLocalDisk(db)) {
    const env = getAppEnv();
    const storageRoot = path.resolve(env.storageDir);
    const fullPath = path.resolve(storageRoot, relativePath);
    if (!isPathInsideRoot(storageRoot, fullPath)) {
      throw new ConflictError('Lokasi penyimpanan PDF tidak valid.');
    }
    fs.mkdirSync(path.dirname(fullPath), { recursive: true });
    fs.writeFileSync(fullPath, pdfBuffer);
  }

  const id = randomUUID();
  const now = nowUtcIso();

  await runWriteTransaction(db, async (tx) => {
    await tx
      .insert(documents)
      .values({
        id,
        workspaceId,
        documentType: 'INVOICE_PDF',
        entityType: 'invoices',
        entityId: invoiceId,
        fileName,
        filePath: relativePath,
        version: nextVersion,
        checksum,
        byteSize: pdfBuffer.length,
        generatedAt: now,
        generatedBy: userId,
      })
      .run();

    await recordAudit(tx, {
      workspaceId,
      userId,
      action: 'DOCUMENT_PDF_GENERATED',
      entityType: 'documents',
      entityId: id,
      afterData: {
        documentType: 'INVOICE_PDF',
        targetEntityType: 'invoices',
        targetEntityId: invoiceId,
        version: nextVersion,
        checksum,
      },
    });
  });

  const created = await db.select().from(documents).where(eq(documents.id, id)).get();
  if (!created) throw new NotFoundError('Dokumen PDF tidak ditemukan.');
  return created;
}

export async function generateReconciliationPdf(
  db: AppDatabase,
  workspaceId: string,
  userId: string,
  reconciliationId: string
): Promise<DocumentRecord> {
  const [detail, business] = await Promise.all([
    getReconciliationDetail(db, workspaceId, reconciliationId),
    getBusinessProfile(db, workspaceId),
  ]);

  if (detail.reconciliation.status === 'DRAFT' || detail.reconciliation.status === 'CANCELLED') {
    throw new ConflictError(
      'PDF hanya dapat dibuat untuk rekonsiliasi yang sudah Final.'
    );
  }

  const existingDocs = await listDocumentsForEntity(
    db,
    workspaceId,
    'reconciliations',
    reconciliationId
  );
  const nextVersion = existingDocs.length > 0 ? existingDocs[0].version + 1 : 1;

  const pdfBuffer = buildReconciliationPdfBuffer({ business, detail, version: nextVersion });
  const checksum = createHash('sha256').update(pdfBuffer).digest('hex');

  const safeRef = (detail.reconciliation.referenceNumber ?? reconciliationId).replace(
    /[^A-Za-z0-9_-]/g,
    '_'
  );
  const fileName = `${safeRef}-v${nextVersion}.pdf`;
  const relativePath = `documents/${workspaceId}/reconciliations/${reconciliationId}-v${nextVersion}.pdf`;

  if (shouldUseLocalDisk(db)) {
    const env = getAppEnv();
    const storageRoot = path.resolve(env.storageDir);
    const fullPath = path.resolve(storageRoot, relativePath);
    if (!isPathInsideRoot(storageRoot, fullPath)) {
      throw new ConflictError('Lokasi penyimpanan PDF tidak valid.');
    }
    fs.mkdirSync(path.dirname(fullPath), { recursive: true });
    fs.writeFileSync(fullPath, pdfBuffer);
  }

  const id = randomUUID();
  const now = nowUtcIso();

  await runWriteTransaction(db, async (tx) => {
    await tx
      .insert(documents)
      .values({
        id,
        workspaceId,
        documentType: 'RECONCILIATION_PDF',
        entityType: 'reconciliations',
        entityId: reconciliationId,
        fileName,
        filePath: relativePath,
        version: nextVersion,
        checksum,
        byteSize: pdfBuffer.length,
        generatedAt: now,
        generatedBy: userId,
      })
      .run();

    await recordAudit(tx, {
      workspaceId,
      userId,
      action: 'DOCUMENT_PDF_GENERATED',
      entityType: 'documents',
      entityId: id,
      afterData: {
        documentType: 'RECONCILIATION_PDF',
        targetEntityType: 'reconciliations',
        targetEntityId: reconciliationId,
        version: nextVersion,
        checksum,
      },
    });
  });

  const created = await db.select().from(documents).where(eq(documents.id, id)).get();
  if (!created) throw new NotFoundError('Dokumen PDF tidak ditemukan.');
  return created;
}

export async function readDocumentFile(
  db: AppDatabase,
  workspaceId: string,
  documentId: string
): Promise<{ record: DocumentRecord; buffer: Buffer }> {
  const record = await db
    .select()
    .from(documents)
    .where(and(eq(documents.id, documentId), eq(documents.workspaceId, workspaceId)))
    .get();
  if (!record) {
    throw new NotFoundError('Dokumen PDF tidak ditemukan.');
  }

  if (shouldUseLocalDisk(db)) {
    const env = getAppEnv();
    const storageRoot = path.resolve(env.storageDir);
    const resolved = path.resolve(storageRoot, record.filePath);
    if (isPathInsideRoot(storageRoot, resolved) && fs.existsSync(resolved)) {
      return {
        record,
        buffer: fs.readFileSync(resolved),
      };
    }
  }

  // Cloud mode or post-restore fallback: deterministically rebuild the PDF buffer in memory
  const business = await getBusinessProfile(db, workspaceId);
  if (record.entityType === 'invoices') {
    const detail = await getInvoiceDetail(db, workspaceId, record.entityId);
    return {
      record,
      buffer: buildInvoicePdfBuffer({ business, detail, version: record.version }),
    };
  }

  const detail = await getReconciliationDetail(db, workspaceId, record.entityId);
  return {
    record,
    buffer: buildReconciliationPdfBuffer({ business, detail, version: record.version }),
  };
}
