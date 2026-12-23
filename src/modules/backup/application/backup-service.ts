import { createHash, randomUUID } from 'node:crypto';
import { eq, inArray, sql } from 'drizzle-orm';
import { z } from 'zod';
import { isRemoteDatabaseInstance, runWriteTransaction, type AppDatabase } from '@/db';
import {
  auditLogs,
  businessProfiles,
  consignmentItems,
  consignments,
  documentSequences,
  documents,
  invoiceItems,
  invoiceReconciliations,
  invoices,
  partnerAgreements,
  partnerProducts,
  partners,
  paymentAllocations,
  payments,
  products,
  reconciliationItems,
  reconciliations,
  returnRecords,
  stockLedger,
  users,
} from '@/db/schema';
import { nowUtcIso } from '@/lib/date';
import { ValidationError } from '@/lib/errors';
import { recordAudit } from '@/modules/audit/application/audit-service';

export interface BackupTablesPayload {
  businessProfiles: (typeof businessProfiles.$inferSelect)[];
  products: (typeof products.$inferSelect)[];
  partners: (typeof partners.$inferSelect)[];
  partnerAgreements: (typeof partnerAgreements.$inferSelect)[];
  partnerProducts: (typeof partnerProducts.$inferSelect)[];
  consignments: (typeof consignments.$inferSelect)[];
  consignmentItems: (typeof consignmentItems.$inferSelect)[];
  stockLedger: (typeof stockLedger.$inferSelect)[];
  reconciliations: (typeof reconciliations.$inferSelect)[];
  reconciliationItems: (typeof reconciliationItems.$inferSelect)[];
  returnRecords: (typeof returnRecords.$inferSelect)[];
  invoices: (typeof invoices.$inferSelect)[];
  invoiceReconciliations: (typeof invoiceReconciliations.$inferSelect)[];
  invoiceItems: (typeof invoiceItems.$inferSelect)[];
  payments: (typeof payments.$inferSelect)[];
  paymentAllocations: (typeof paymentAllocations.$inferSelect)[];
  documents: (typeof documents.$inferSelect)[];
  documentSequences: (typeof documentSequences.$inferSelect)[];
  auditLogs: (typeof auditLogs.$inferSelect)[];
}

export interface TitipTrackBackupBundle {
  format: 'titiptrack-backup';
  schemaVersion: 1;
  exportedAt: string;
  checksum: string;
  tables: BackupTablesPayload;
}

export interface RestoreSummary {
  restoredAt: string;
  counts: Record<keyof BackupTablesPayload, number>;
}

const tablesSchema = z.object({
  businessProfiles: z.array(z.record(z.string(), z.unknown())),
  products: z.array(z.record(z.string(), z.unknown())),
  partners: z.array(z.record(z.string(), z.unknown())),
  partnerAgreements: z.array(z.record(z.string(), z.unknown())),
  partnerProducts: z.array(z.record(z.string(), z.unknown())),
  consignments: z.array(z.record(z.string(), z.unknown())),
  consignmentItems: z.array(z.record(z.string(), z.unknown())),
  stockLedger: z.array(z.record(z.string(), z.unknown())),
  reconciliations: z.array(z.record(z.string(), z.unknown())),
  reconciliationItems: z.array(z.record(z.string(), z.unknown())),
  returnRecords: z.array(z.record(z.string(), z.unknown())),
  invoices: z.array(z.record(z.string(), z.unknown())),
  invoiceReconciliations: z.array(z.record(z.string(), z.unknown())),
  invoiceItems: z.array(z.record(z.string(), z.unknown())),
  payments: z.array(z.record(z.string(), z.unknown())),
  paymentAllocations: z.array(z.record(z.string(), z.unknown())),
  documents: z.array(z.record(z.string(), z.unknown())),
  documentSequences: z.array(z.record(z.string(), z.unknown())),
  auditLogs: z.array(z.record(z.string(), z.unknown())),
});

const backupBundleSchema = z.object({
  format: z.literal('titiptrack-backup'),
  schemaVersion: z.literal(1),
  exportedAt: z.string().min(1),
  checksum: z.string().regex(/^[a-f0-9]{64}$/i, 'Checksum SHA-256 tidak valid'),
  tables: tablesSchema,
});

function computeTablesChecksum(tables: BackupTablesPayload): string {
  return createHash('sha256').update(JSON.stringify(tables)).digest('hex');
}

export async function exportBackupBundle(
  db: AppDatabase,
  workspaceId: string,
  userId: string
): Promise<TitipTrackBackupBundle> {
  const [
    businessProfilesRows,
    productsRows,
    partnersRows,
    partnerAgreementsRows,
    partnerProductsRows,
    consignmentsRows,
    stockLedgerRows,
    reconciliationsRows,
    returnRecordsRows,
    invoicesRows,
    paymentsRows,
    documentsRows,
    documentSequencesRows,
    auditLogsRows,
  ] = await Promise.all([
    db.select().from(businessProfiles).where(eq(businessProfiles.workspaceId, workspaceId)).all(),
    db.select().from(products).where(eq(products.workspaceId, workspaceId)).all(),
    db.select().from(partners).where(eq(partners.workspaceId, workspaceId)).all(),
    db.select().from(partnerAgreements).where(eq(partnerAgreements.workspaceId, workspaceId)).all(),
    db.select().from(partnerProducts).where(eq(partnerProducts.workspaceId, workspaceId)).all(),
    db.select().from(consignments).where(eq(consignments.workspaceId, workspaceId)).all(),
    db.select().from(stockLedger).where(eq(stockLedger.workspaceId, workspaceId)).all(),
    db.select().from(reconciliations).where(eq(reconciliations.workspaceId, workspaceId)).all(),
    db.select().from(returnRecords).where(eq(returnRecords.workspaceId, workspaceId)).all(),
    db.select().from(invoices).where(eq(invoices.workspaceId, workspaceId)).all(),
    db.select().from(payments).where(eq(payments.workspaceId, workspaceId)).all(),
    db.select().from(documents).where(eq(documents.workspaceId, workspaceId)).all(),
    db.select().from(documentSequences).where(eq(documentSequences.workspaceId, workspaceId)).all(),
    db.select().from(auditLogs).where(eq(auditLogs.workspaceId, workspaceId)).all(),
  ]);

  const consignmentIds = consignmentsRows.map((c) => c.id);
  const reconciliationIds = reconciliationsRows.map((r) => r.id);
  const invoiceIds = invoicesRows.map((i) => i.id);
  const paymentIds = paymentsRows.map((p) => p.id);

  const [
    consignmentItemsRows,
    reconciliationItemsRows,
    invoiceReconciliationsRows,
    invoiceItemsRows,
    paymentAllocationsRows,
  ] = await Promise.all([
    consignmentIds.length > 0
      ? db.select().from(consignmentItems).where(inArray(consignmentItems.consignmentId, consignmentIds)).all()
      : Promise.resolve([]),
    reconciliationIds.length > 0
      ? db
          .select()
          .from(reconciliationItems)
          .where(inArray(reconciliationItems.reconciliationId, reconciliationIds))
          .all()
      : Promise.resolve([]),
    invoiceIds.length > 0
      ? db
          .select()
          .from(invoiceReconciliations)
          .where(inArray(invoiceReconciliations.invoiceId, invoiceIds))
          .all()
      : Promise.resolve([]),
    invoiceIds.length > 0
      ? db.select().from(invoiceItems).where(inArray(invoiceItems.invoiceId, invoiceIds)).all()
      : Promise.resolve([]),
    paymentIds.length > 0
      ? db.select().from(paymentAllocations).where(inArray(paymentAllocations.paymentId, paymentIds)).all()
      : Promise.resolve([]),
  ]);

  const tables: BackupTablesPayload = {
    businessProfiles: businessProfilesRows,
    products: productsRows,
    partners: partnersRows,
    partnerAgreements: partnerAgreementsRows,
    partnerProducts: partnerProductsRows,
    consignments: consignmentsRows,
    consignmentItems: consignmentItemsRows,
    stockLedger: stockLedgerRows,
    reconciliations: reconciliationsRows,
    reconciliationItems: reconciliationItemsRows,
    returnRecords: returnRecordsRows,
    invoices: invoicesRows,
    invoiceReconciliations: invoiceReconciliationsRows,
    invoiceItems: invoiceItemsRows,
    payments: paymentsRows,
    paymentAllocations: paymentAllocationsRows,
    documents: documentsRows,
    documentSequences: documentSequencesRows,
    auditLogs: auditLogsRows,
  };

  const checksum = computeTablesChecksum(tables);

  await runWriteTransaction(db, async (tx) => {
    await recordAudit(tx, {
      workspaceId,
      userId,
      action: 'BACKUP_EXPORTED',
      entityType: 'backup',
      entityId: randomUUID(),
      afterData: {
        checksum,
        counts: {
          products: tables.products.length,
          partners: tables.partners.length,
          consignments: tables.consignments.length,
          reconciliations: tables.reconciliations.length,
          invoices: tables.invoices.length,
          payments: tables.payments.length,
        },
      },
    });
  });

  return {
    format: 'titiptrack-backup',
    schemaVersion: 1,
    exportedAt: nowUtcIso(),
    checksum,
    tables,
  };
}

export function validateBackupBundle(raw: unknown): TitipTrackBackupBundle {
  const parsed = backupBundleSchema.safeParse(raw);
  if (!parsed.success) {
    throw new ValidationError(
      'Format berkas backup tidak valid atau tidak dikenali sebagai backup TitipTrack v1.'
    );
  }

  const bundle = parsed.data as unknown as TitipTrackBackupBundle;
  const expectedChecksum = computeTablesChecksum(bundle.tables);
  if (bundle.checksum.toLowerCase() !== expectedChecksum.toLowerCase()) {
    throw new ValidationError(
      'Validasi integritas gagal: checksum berkas backup tidak cocok (berkas rusak atau telah dimodifikasi).'
    );
  }

  // Basic referential checks before wiping active tables
  const partnerIds = new Set(bundle.tables.partners.map((p) => p.id));
  const productIds = new Set(bundle.tables.products.map((p) => p.id));
  const consignmentIds = new Set(bundle.tables.consignments.map((c) => c.id));
  const reconciliationIds = new Set(bundle.tables.reconciliations.map((r) => r.id));
  const invoiceIds = new Set(bundle.tables.invoices.map((i) => i.id));
  const paymentIds = new Set(bundle.tables.payments.map((p) => p.id));

  for (const item of bundle.tables.consignmentItems) {
    if (!consignmentIds.has(item.consignmentId) || !productIds.has(item.productId)) {
      throw new ValidationError('Integritas data backup gagal pada item penitipan.');
    }
  }
  for (const ledger of bundle.tables.stockLedger) {
    if (!productIds.has(ledger.productId)) {
      throw new ValidationError('Integritas data backup gagal pada entri stock ledger.');
    }
    if (ledger.partnerId && !partnerIds.has(ledger.partnerId)) {
      throw new ValidationError('Integritas data backup gagal: mitra pada stock ledger tidak ditemukan.');
    }
  }
  for (const item of bundle.tables.reconciliationItems) {
    if (!reconciliationIds.has(item.reconciliationId) || !productIds.has(item.productId)) {
      throw new ValidationError('Integritas data backup gagal pada item rekonsiliasi.');
    }
  }
  for (const link of bundle.tables.invoiceReconciliations) {
    if (!invoiceIds.has(link.invoiceId) || !reconciliationIds.has(link.reconciliationId)) {
      throw new ValidationError('Integritas data backup gagal pada tautan tagihan-rekonsiliasi.');
    }
  }
  for (const alloc of bundle.tables.paymentAllocations) {
    if (!paymentIds.has(alloc.paymentId) || !invoiceIds.has(alloc.invoiceId)) {
      throw new ValidationError('Integritas data backup gagal pada alokasi pembayaran.');
    }
  }

  const isSafeRelativeStoragePath = (value: string): boolean => {
    if (!value || value.includes('\0') || value.startsWith('/') || value.startsWith('\\') || /^[a-zA-Z]:/.test(value)) {
      return false;
    }
    const segments = value.split(/[\\/]/);
    return !segments.includes('..');
  };

  for (const doc of bundle.tables.documents) {
    if (typeof doc.filePath !== 'string' || !isSafeRelativeStoragePath(doc.filePath)) {
      throw new ValidationError('Integritas data backup gagal: path berkas dokumen tidak valid.');
    }
  }
  for (const profile of bundle.tables.businessProfiles) {
    if (
      profile.logoPath !== null &&
      profile.logoPath !== undefined &&
      (typeof profile.logoPath !== 'string' || !isSafeRelativeStoragePath(profile.logoPath))
    ) {
      throw new ValidationError('Integritas data backup gagal: path logo usaha tidak valid.');
    }
  }

  return bundle;
}

export async function restoreBackupBundle(
  db: AppDatabase,
  workspaceId: string,
  userId: string,
  raw: unknown
): Promise<RestoreSummary> {
  const bundle = validateBackupBundle(raw);
  const { tables } = bundle;

  await runWriteTransaction(db, async (tx) => {
    const existingUsers = await tx
      .select({ id: users.id })
      .from(users)
      .where(eq(users.workspaceId, workspaceId))
      .all();
    const validUserIds = new Set(existingUsers.map((u) => u.id));
    const mapUser = (uid: string) => (validUserIds.has(uid) ? uid : userId);
    const mapNullableUser = (uid: string | null) =>
      uid ? (validUserIds.has(uid) ? uid : userId) : null;

    const [wsConsignments, wsReconciliations, wsInvoices, wsPayments] = await Promise.all([
      tx.select({ id: consignments.id }).from(consignments).where(eq(consignments.workspaceId, workspaceId)).all(),
      tx.select({ id: reconciliations.id }).from(reconciliations).where(eq(reconciliations.workspaceId, workspaceId)).all(),
      tx.select({ id: invoices.id }).from(invoices).where(eq(invoices.workspaceId, workspaceId)).all(),
      tx.select({ id: payments.id }).from(payments).where(eq(payments.workspaceId, workspaceId)).all(),
    ]);
    const wsConsignmentIds = wsConsignments.map((c) => c.id);
    const wsReconciliationIds = wsReconciliations.map((r) => r.id);
    const wsInvoiceIds = wsInvoices.map((i) => i.id);
    const wsPaymentIds = wsPayments.map((p) => p.id);

    // Delete in strict reverse foreign-key order (scoped to workspaceId)
    await tx.delete(auditLogs).where(eq(auditLogs.workspaceId, workspaceId)).run();
    await tx.delete(documentSequences).where(eq(documentSequences.workspaceId, workspaceId)).run();
    await tx.delete(documents).where(eq(documents.workspaceId, workspaceId)).run();
    if (wsPaymentIds.length > 0) {
      await tx.delete(paymentAllocations).where(inArray(paymentAllocations.paymentId, wsPaymentIds)).run();
    }
    await tx.delete(payments).where(eq(payments.workspaceId, workspaceId)).run();
    if (wsInvoiceIds.length > 0) {
      await tx.delete(invoiceItems).where(inArray(invoiceItems.invoiceId, wsInvoiceIds)).run();
      await tx.delete(invoiceReconciliations).where(inArray(invoiceReconciliations.invoiceId, wsInvoiceIds)).run();
    }
    await tx.delete(invoices).where(eq(invoices.workspaceId, workspaceId)).run();
    await tx.delete(returnRecords).where(eq(returnRecords.workspaceId, workspaceId)).run();
    if (wsReconciliationIds.length > 0) {
      await tx
        .delete(reconciliationItems)
        .where(inArray(reconciliationItems.reconciliationId, wsReconciliationIds))
        .run();
    }
    await tx.delete(reconciliations).where(eq(reconciliations.workspaceId, workspaceId)).run();
    await tx.delete(stockLedger).where(eq(stockLedger.workspaceId, workspaceId)).run();
    if (wsConsignmentIds.length > 0) {
      await tx
        .delete(consignmentItems)
        .where(inArray(consignmentItems.consignmentId, wsConsignmentIds))
        .run();
    }
    await tx.delete(consignments).where(eq(consignments.workspaceId, workspaceId)).run();
    await tx.delete(partnerProducts).where(eq(partnerProducts.workspaceId, workspaceId)).run();
    await tx.delete(partnerAgreements).where(eq(partnerAgreements.workspaceId, workspaceId)).run();
    await tx.delete(partners).where(eq(partners.workspaceId, workspaceId)).run();
    await tx.delete(products).where(eq(products.workspaceId, workspaceId)).run();
    await tx.delete(businessProfiles).where(eq(businessProfiles.workspaceId, workspaceId)).run();

    // Re-insert in foreign-key dependency order (forcing current workspaceId)
    if (tables.businessProfiles.length > 0) {
      await tx
        .insert(businessProfiles)
        .values(tables.businessProfiles.map((b) => ({ ...b, workspaceId })))
        .run();
    }
    if (tables.products.length > 0) {
      await tx
        .insert(products)
        .values(tables.products.map((p) => ({ ...p, workspaceId })))
        .run();
    }
    if (tables.partners.length > 0) {
      await tx
        .insert(partners)
        .values(tables.partners.map((p) => ({ ...p, workspaceId })))
        .run();
    }
    if (tables.partnerAgreements.length > 0) {
      await tx
        .insert(partnerAgreements)
        .values(tables.partnerAgreements.map((a) => ({ ...a, workspaceId })))
        .run();
    }
    if (tables.partnerProducts.length > 0) {
      await tx
        .insert(partnerProducts)
        .values(tables.partnerProducts.map((pp) => ({ ...pp, workspaceId })))
        .run();
    }
    if (tables.consignments.length > 0) {
      await tx
        .insert(consignments)
        .values(
          tables.consignments.map((c) => ({ ...c, workspaceId, createdBy: mapUser(c.createdBy) }))
        )
        .run();
    }
    if (tables.consignmentItems.length > 0) {
      await tx.insert(consignmentItems).values(tables.consignmentItems).run();
    }
    if (tables.stockLedger.length > 0) {
      await tx
        .insert(stockLedger)
        .values(
          tables.stockLedger.map((s) => ({ ...s, workspaceId, createdBy: mapUser(s.createdBy) }))
        )
        .run();
    }
    if (tables.reconciliations.length > 0) {
      await tx
        .insert(reconciliations)
        .values(
          tables.reconciliations.map((r) => ({ ...r, workspaceId, createdBy: mapUser(r.createdBy) }))
        )
        .run();
    }
    if (tables.reconciliationItems.length > 0) {
      await tx.insert(reconciliationItems).values(tables.reconciliationItems).run();
    }
    if (tables.returnRecords.length > 0) {
      await tx
        .insert(returnRecords)
        .values(
          tables.returnRecords.map((r) => ({
            ...r,
            workspaceId,
            createdBy: mapUser(r.createdBy),
            receivedBy: mapNullableUser(r.receivedBy),
          }))
        )
        .run();
    }
    if (tables.invoices.length > 0) {
      await tx
        .insert(invoices)
        .values(tables.invoices.map((i) => ({ ...i, workspaceId, createdBy: mapUser(i.createdBy) })))
        .run();
    }
    if (tables.invoiceReconciliations.length > 0) {
      await tx.insert(invoiceReconciliations).values(tables.invoiceReconciliations).run();
    }
    if (tables.invoiceItems.length > 0) {
      await tx.insert(invoiceItems).values(tables.invoiceItems).run();
    }
    if (tables.payments.length > 0) {
      await tx
        .insert(payments)
        .values(tables.payments.map((p) => ({ ...p, workspaceId, createdBy: mapUser(p.createdBy) })))
        .run();
    }
    if (tables.paymentAllocations.length > 0) {
      await tx.insert(paymentAllocations).values(tables.paymentAllocations).run();
    }
    if (tables.documents.length > 0) {
      await tx
        .insert(documents)
        .values(
          tables.documents.map((d) => ({ ...d, workspaceId, generatedBy: mapUser(d.generatedBy) }))
        )
        .run();
    }
    if (tables.documentSequences.length > 0) {
      await tx
        .insert(documentSequences)
        .values(tables.documentSequences.map((ds) => ({ ...ds, workspaceId })))
        .run();
    }
    if (tables.auditLogs.length > 0) {
      await tx
        .insert(auditLogs)
        .values(
          tables.auditLogs.map((a) => ({ ...a, workspaceId, userId: mapNullableUser(a.userId) }))
        )
        .run();
    }

    // Verify zero SQLite foreign-key violations inside the transaction before commit (local SQLite only)
    if (!isRemoteDatabaseInstance(db)) {
      const fkIssues = await tx.all(sql`PRAGMA foreign_key_check`);
      if (fkIssues.length > 0) {
        throw new ValidationError(
          `Validasi foreign key gagal setelah pemulihan (${fkIssues.length} pelanggaran).`
        );
      }
    }

    await recordAudit(tx, {
      workspaceId,
      userId,
      action: 'BACKUP_RESTORED',
      entityType: 'backup',
      entityId: randomUUID(),
      afterData: {
        exportedAt: bundle.exportedAt,
        checksum: bundle.checksum,
        restoredProducts: tables.products.length,
        restoredPartners: tables.partners.length,
        restoredInvoices: tables.invoices.length,
      },
    });
  });

  return {
    restoredAt: nowUtcIso(),
    counts: {
      businessProfiles: tables.businessProfiles.length,
      products: tables.products.length,
      partners: tables.partners.length,
      partnerAgreements: tables.partnerAgreements.length,
      partnerProducts: tables.partnerProducts.length,
      consignments: tables.consignments.length,
      consignmentItems: tables.consignmentItems.length,
      stockLedger: tables.stockLedger.length,
      reconciliations: tables.reconciliations.length,
      reconciliationItems: tables.reconciliationItems.length,
      returnRecords: tables.returnRecords.length,
      invoices: tables.invoices.length,
      invoiceReconciliations: tables.invoiceReconciliations.length,
      invoiceItems: tables.invoiceItems.length,
      payments: tables.payments.length,
      paymentAllocations: tables.paymentAllocations.length,
      documents: tables.documents.length,
      documentSequences: tables.documentSequences.length,
      auditLogs: tables.auditLogs.length,
    },
  };
}
