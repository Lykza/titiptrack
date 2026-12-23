import { randomUUID } from 'node:crypto';
import { and, asc, desc, eq, gte, inArray, lte, sql } from 'drizzle-orm';
import { runWriteTransaction, type AppDatabase, type AppTransaction } from '@/db';
import {
  invoiceItems,
  invoiceReconciliations,
  invoices,
  partnerAgreements,
  paymentAllocations,
  payments,
  partners,
  products,
  reconciliationItems,
  reconciliations,
  type InvoiceItemRecord,
  type InvoiceRecord,
} from '@/db/schema';
import { nowUtcIso } from '@/lib/date';
import { ConflictError, NotFoundError, ValidationError } from '@/lib/errors';
import { formatBps } from '@/lib/money';
import { nextDocumentNumber } from '@/lib/sequence';
import { recordAudit } from '@/modules/audit/application/audit-service';
import { computeInvoiceTotals } from '../domain/calculations';
import type { CreateInvoiceInput, VoidInvoiceInput } from '../domain/validation';

export type InvoiceStatus = InvoiceRecord['status'];
export type BillingMode = InvoiceRecord['billingMode'];

export interface BillableReconciliationItem {
  id: string;
  referenceNumber: string | null;
  periodStart: string;
  periodEnd: string;
  finalizedAt: string | null;
  totalSoldQuantity: number;
  grossSales: number;
  commissionTotal: number;
  netSales: number;
  additionalCharges: number;
  totalObligation: number;
}

export interface BillableReconciliationsResult {
  partnerId: string;
  partnerName: string;
  preferredPaymentMode: BillingMode;
  reconciliations: BillableReconciliationItem[];
}

export interface InvoiceListItem extends InvoiceRecord {
  partnerName: string;
  paidAmount: number;
  outstandingAmount: number;
  reconciliationReferences: string[];
}

export interface InvoiceDetailAllocation {
  id: string;
  paymentId: string;
  paymentNumber: string;
  paymentDate: string;
  paymentMethod: 'TRANSFER' | 'CASH' | 'QRIS' | 'OTHER';
  paymentStatus: 'RECORDED' | 'REVERSED';
  allocatedAmount: number;
}

export interface InvoiceDetailView {
  invoice: InvoiceRecord;
  partner: {
    id: string;
    name: string;
    address: string;
    whatsappNumber: string;
  };
  items: InvoiceItemRecord[];
  linkedReconciliations: {
    id: string;
    referenceNumber: string | null;
    periodStart: string;
    periodEnd: string;
  }[];
  allocations: InvoiceDetailAllocation[];
  paidAmount: number;
  outstandingAmount: number;
}

export interface InvoiceListFilter {
  partnerId?: string;
  status?: 'ALL' | InvoiceStatus;
  dateFrom?: string;
  dateTo?: string;
}

function isUniqueConstraintError(error: unknown): boolean {
  if (!(error instanceof Error)) return false;
  const msg = error.message.toLowerCase();
  return msg.includes('unique constraint') || msg.includes('sqlite_constraint');
}

export async function getRecordedPaidMap(
  dbOrTx: AppDatabase | AppTransaction,
  invoiceIds: string[]
): Promise<Map<string, number>> {
  if (invoiceIds.length === 0) return new Map();

  const rows = await dbOrTx
    .select({
      invoiceId: paymentAllocations.invoiceId,
      paidAmount: sql<number>`COALESCE(SUM(${paymentAllocations.allocatedAmount}), 0)`,
    })
    .from(paymentAllocations)
    .innerJoin(payments, eq(paymentAllocations.paymentId, payments.id))
    .where(
      and(
        inArray(paymentAllocations.invoiceId, invoiceIds),
        eq(payments.status, 'RECORDED')
      )
    )
    .groupBy(paymentAllocations.invoiceId)
    .all();

  return new Map(rows.map((r) => [r.invoiceId, Number(r.paidAmount)]));
}

export async function listBillableReconciliations(
  db: AppDatabase,
  workspaceId: string,
  partnerId: string
): Promise<BillableReconciliationsResult> {
  const partner = await db
    .select()
    .from(partners)
    .where(and(eq(partners.id, partnerId), eq(partners.workspaceId, workspaceId)))
    .get();
  if (!partner) {
    throw new NotFoundError('Toko mitra tidak ditemukan.');
  }

  const activeAgreement = await db
    .select({ paymentMode: partnerAgreements.paymentMode })
    .from(partnerAgreements)
    .where(
      and(
        eq(partnerAgreements.workspaceId, workspaceId),
        eq(partnerAgreements.partnerId, partnerId),
        eq(partnerAgreements.status, 'ACTIVE')
      )
    )
    .get();

  const finalRecs = await db
    .select()
    .from(reconciliations)
    .where(
      and(
        eq(reconciliations.workspaceId, workspaceId),
        eq(reconciliations.partnerId, partnerId),
        eq(reconciliations.status, 'FINAL')
      )
    )
    .orderBy(asc(reconciliations.periodStart), asc(reconciliations.createdAt))
    .all();

  if (finalRecs.length === 0) {
    return {
      partnerId: partner.id,
      partnerName: partner.name,
      preferredPaymentMode: activeAgreement?.paymentMode ?? 'PER_RECONCILIATION',
      reconciliations: [],
    };
  }

  const finalIds = finalRecs.map((r) => r.id);
  const alreadyBilled = await db
    .select({ reconciliationId: invoiceReconciliations.reconciliationId })
    .from(invoiceReconciliations)
    .where(
      and(
        inArray(invoiceReconciliations.reconciliationId, finalIds),
        eq(invoiceReconciliations.isActive, true)
      )
    )
    .all();

  const billedSet = new Set(alreadyBilled.map((b) => b.reconciliationId));
  const unbilledRecs = finalRecs.filter((r) => !billedSet.has(r.id));

  if (unbilledRecs.length === 0) {
    return {
      partnerId: partner.id,
      partnerName: partner.name,
      preferredPaymentMode: activeAgreement?.paymentMode ?? 'PER_RECONCILIATION',
      reconciliations: [],
    };
  }

  const unbilledIds = unbilledRecs.map((r) => r.id);
  const items = await db
    .select()
    .from(reconciliationItems)
    .where(inArray(reconciliationItems.reconciliationId, unbilledIds))
    .all();

  const itemsByRec = new Map<string, typeof items>();
  for (const item of items) {
    const arr = itemsByRec.get(item.reconciliationId) ?? [];
    arr.push(item);
    itemsByRec.set(item.reconciliationId, arr);
  }

  const billable = unbilledRecs.map((rec) => {
    const recItems = itemsByRec.get(rec.id) ?? [];
    let totalSoldQuantity = 0;
    let grossSales = 0;
    let commissionTotal = 0;
    let netSales = 0;
    let additionalCharges = 0;

    for (const item of recItems) {
      totalSoldQuantity += item.soldQuantity;
      grossSales += item.grossSales;
      commissionTotal += item.commissionAmount;
      netSales += item.netSales;
      additionalCharges += item.damageChargeTotal + item.lossChargeTotal;
    }

    return {
      id: rec.id,
      referenceNumber: rec.referenceNumber,
      periodStart: rec.periodStart,
      periodEnd: rec.periodEnd,
      finalizedAt: rec.finalizedAt,
      totalSoldQuantity,
      grossSales,
      commissionTotal,
      netSales,
      additionalCharges,
      totalObligation: netSales + additionalCharges,
    };
  });

  return {
    partnerId: partner.id,
    partnerName: partner.name,
    preferredPaymentMode: activeAgreement?.paymentMode ?? 'PER_RECONCILIATION',
    reconciliations: billable,
  };
}

export async function listInvoices(
  db: AppDatabase,
  workspaceId: string,
  filter: InvoiceListFilter = {}
): Promise<InvoiceListItem[]> {
  const conditions = [eq(invoices.workspaceId, workspaceId)];
  if (filter.partnerId) {
    conditions.push(eq(invoices.partnerId, filter.partnerId));
  }
  if (filter.status && filter.status !== 'ALL') {
    conditions.push(eq(invoices.status, filter.status));
  }
  if (filter.dateFrom) {
    conditions.push(gte(invoices.issueDate, filter.dateFrom));
  }
  if (filter.dateTo) {
    conditions.push(lte(invoices.issueDate, filter.dateTo));
  }

  const rows = await db
    .select({
      invoice: invoices,
      partnerName: partners.name,
    })
    .from(invoices)
    .innerJoin(partners, eq(invoices.partnerId, partners.id))
    .where(conditions.length > 0 ? and(...conditions) : undefined)
    .orderBy(desc(invoices.issueDate), desc(invoices.createdAt))
    .all();

  if (rows.length === 0) return [];

  const invoiceIds = rows.map((r) => r.invoice.id);
  const [paidMap, links] = await Promise.all([
    getRecordedPaidMap(db, invoiceIds),
    db
      .select({
        invoiceId: invoiceReconciliations.invoiceId,
        referenceNumber: reconciliations.referenceNumber,
      })
      .from(invoiceReconciliations)
      .innerJoin(reconciliations, eq(invoiceReconciliations.reconciliationId, reconciliations.id))
      .where(inArray(invoiceReconciliations.invoiceId, invoiceIds))
      .all(),
  ]);

  const refsByInvoice = new Map<string, string[]>();
  for (const l of links) {
    if (!l.referenceNumber) continue;
    const arr = refsByInvoice.get(l.invoiceId) ?? [];
    arr.push(l.referenceNumber);
    refsByInvoice.set(l.invoiceId, arr);
  }

  return rows.map(({ invoice, partnerName }) => {
    const paidAmount = paidMap.get(invoice.id) ?? 0;
    const outstandingAmount =
      invoice.status === 'VOIDED' ? 0 : Math.max(0, invoice.totalAmount - paidAmount);
    return {
      ...invoice,
      partnerName,
      paidAmount,
      outstandingAmount,
      reconciliationReferences: refsByInvoice.get(invoice.id) ?? [],
    };
  });
}

export async function getInvoiceDetail(
  db: AppDatabase,
  workspaceId: string,
  id: string
): Promise<InvoiceDetailView> {
  const row = await db
    .select({
      invoice: invoices,
      partner: {
        id: partners.id,
        name: partners.name,
        address: partners.address,
        whatsappNumber: partners.whatsappNumber,
      },
    })
    .from(invoices)
    .innerJoin(partners, eq(invoices.partnerId, partners.id))
    .where(and(eq(invoices.id, id), eq(invoices.workspaceId, workspaceId)))
    .get();

  if (!row) {
    throw new NotFoundError('Tagihan tidak ditemukan.');
  }

  const [items, linkedRecs, allocRows] = await Promise.all([
    db.select().from(invoiceItems).where(eq(invoiceItems.invoiceId, id)).all(),
    db
      .select({
        id: reconciliations.id,
        referenceNumber: reconciliations.referenceNumber,
        periodStart: reconciliations.periodStart,
        periodEnd: reconciliations.periodEnd,
      })
      .from(invoiceReconciliations)
      .innerJoin(reconciliations, eq(invoiceReconciliations.reconciliationId, reconciliations.id))
      .where(eq(invoiceReconciliations.invoiceId, id))
      .orderBy(asc(reconciliations.periodStart))
      .all(),
    db
      .select({
        id: paymentAllocations.id,
        paymentId: payments.id,
        paymentNumber: payments.paymentNumber,
        paymentDate: payments.paymentDate,
        paymentMethod: payments.paymentMethod,
        paymentStatus: payments.status,
        allocatedAmount: paymentAllocations.allocatedAmount,
      })
      .from(paymentAllocations)
      .innerJoin(payments, eq(paymentAllocations.paymentId, payments.id))
      .where(eq(paymentAllocations.invoiceId, id))
      .orderBy(desc(payments.paymentDate), desc(payments.createdAt))
      .all(),
  ]);

  const paidAmount = allocRows
    .filter((a) => a.paymentStatus === 'RECORDED')
    .reduce((sum, a) => sum + a.allocatedAmount, 0);

  const outstandingAmount =
    row.invoice.status === 'VOIDED' ? 0 : Math.max(0, row.invoice.totalAmount - paidAmount);

  return {
    invoice: row.invoice,
    partner: row.partner,
    items,
    linkedReconciliations: linkedRecs,
    allocations: allocRows,
    paidAmount,
    outstandingAmount,
  };
}

export async function createInvoice(
  db: AppDatabase,
  workspaceId: string,
  userId: string,
  input: CreateInvoiceInput
): Promise<InvoiceDetailView> {
  const id = randomUUID();
  const now = nowUtcIso();

  try {
    await runWriteTransaction(db, async (tx) => {
      const partner = await tx
        .select()
        .from(partners)
        .where(and(eq(partners.id, input.partnerId), eq(partners.workspaceId, workspaceId)))
        .get();
      if (!partner) {
        throw new NotFoundError('Toko mitra tidak ditemukan.');
      }

      const recs = await tx
        .select()
        .from(reconciliations)
        .where(
          and(
            eq(reconciliations.workspaceId, workspaceId),
            inArray(reconciliations.id, input.reconciliationIds)
          )
        )
        .all();

      if (recs.length !== input.reconciliationIds.length) {
        throw new NotFoundError('Salah satu rekonsiliasi yang dipilih tidak ditemukan.');
      }

      for (const rec of recs) {
        if (rec.partnerId !== input.partnerId) {
          throw new ValidationError(
            `Rekonsiliasi ${rec.referenceNumber ?? rec.id} bukan milik toko mitra yang dipilih.`
          );
        }
        if (rec.status !== 'FINAL') {
          throw new ValidationError(
            `Rekonsiliasi ${rec.referenceNumber ?? rec.id} harus berstatus Final sebelum ditagihkan.`
          );
        }
      }

      // Check existing active links upfront for clear error messaging
      const existingActiveLinks = await tx
        .select({
          reconciliationId: invoiceReconciliations.reconciliationId,
          referenceNumber: reconciliations.referenceNumber,
        })
        .from(invoiceReconciliations)
        .innerJoin(reconciliations, eq(invoiceReconciliations.reconciliationId, reconciliations.id))
        .where(
          and(
            inArray(invoiceReconciliations.reconciliationId, input.reconciliationIds),
            eq(invoiceReconciliations.isActive, true)
          )
        )
        .all();

      if (existingActiveLinks.length > 0) {
        const refs = existingActiveLinks.map((l) => l.referenceNumber ?? l.reconciliationId).join(', ');
        throw new ConflictError(
          `Rekonsiliasi berikut sudah masuk dalam tagihan aktif lain: ${refs}.`
        );
      }

      const recItems = await tx
        .select({
          item: reconciliationItems,
          productName: products.name,
          productUnit: products.unit,
          recRef: reconciliations.referenceNumber,
        })
        .from(reconciliationItems)
        .innerJoin(products, eq(reconciliationItems.productId, products.id))
        .innerJoin(reconciliations, eq(reconciliationItems.reconciliationId, reconciliations.id))
        .where(inArray(reconciliationItems.reconciliationId, input.reconciliationIds))
        .orderBy(asc(reconciliations.periodStart), asc(products.name))
        .all();

      const totals = computeInvoiceTotals(
        recItems.map((r) => r.item),
        input.adjustments
      );

      const invoiceNumber = input.issueImmediately
        ? await nextDocumentNumber(tx, workspaceId, 'INV')
        : null;

      const initialStatus: InvoiceStatus = input.issueImmediately
        ? totals.totalAmount === 0
          ? 'PAID'
          : 'ISSUED'
        : 'DRAFT';

      await tx
        .insert(invoices)
        .values({
          id,
          workspaceId,
          partnerId: input.partnerId,
          invoiceNumber,
          billingMode: input.billingMode,
          issueDate: input.issueDate,
          dueDate: input.dueDate ?? null,
          subtotalSales: totals.subtotalSales,
          commissionTotal: totals.commissionTotal,
          additionalCharges: totals.additionalCharges,
          adjustments: totals.adjustments,
          totalAmount: totals.totalAmount,
          status: initialStatus,
          notes: input.notes,
          voidReason: null,
          issuedAt: input.issueImmediately ? now : null,
          voidedAt: null,
          createdBy: userId,
          createdAt: now,
          updatedAt: now,
        })
        .run();

      // DB-level lock preventing duplicate billing across concurrent transactions
      for (const recId of input.reconciliationIds) {
        await tx
          .insert(invoiceReconciliations)
          .values({
            id: randomUUID(),
            invoiceId: id,
            reconciliationId: recId,
            isActive: true,
            createdAt: now,
          })
          .run();
      }

      for (const { item, productName, productUnit, recRef } of recItems) {
        if (item.soldQuantity > 0 || item.netSales > 0) {
          await tx
            .insert(invoiceItems)
            .values({
              id: randomUUID(),
              invoiceId: id,
              reconciliationItemId: item.id,
              description: `Penjualan ${productName} (${item.soldQuantity} ${productUnit}, komisi ${formatBps(item.commissionBpsSnapshot)} · ${recRef ?? 'REK'})`,
              quantity: item.soldQuantity,
              unitValue: item.sellingPriceSnapshot,
              lineAmount: item.netSales,
              itemType: 'NET_SALES',
            })
            .run();
        }
        if (item.damageChargeTotal > 0) {
          await tx
            .insert(invoiceItems)
            .values({
              id: randomUUID(),
              invoiceId: id,
              reconciliationItemId: item.id,
              description: `Tanggungan barang rusak: ${productName} (${item.damagedQuantity} ${productUnit} · ${recRef ?? 'REK'})`,
              quantity: item.damagedQuantity,
              unitValue: item.damageChargeSnapshot,
              lineAmount: item.damageChargeTotal,
              itemType: 'DAMAGE_CHARGE',
            })
            .run();
        }
        if (item.lossChargeTotal > 0) {
          await tx
            .insert(invoiceItems)
            .values({
              id: randomUUID(),
              invoiceId: id,
              reconciliationItemId: item.id,
              description: `Tanggungan barang hilang: ${productName} (${item.lostQuantity} ${productUnit} · ${recRef ?? 'REK'})`,
              quantity: item.lostQuantity,
              unitValue: item.lossChargeSnapshot,
              lineAmount: item.lossChargeTotal,
              itemType: 'LOSS_CHARGE',
            })
            .run();
        }
      }

      for (const adj of input.adjustments) {
        await tx
          .insert(invoiceItems)
          .values({
            id: randomUUID(),
            invoiceId: id,
            reconciliationItemId: null,
            description: adj.description,
            quantity: 1,
            unitValue: adj.amount,
            lineAmount: adj.amount,
            itemType: 'ADJUSTMENT',
          })
          .run();
      }

      await recordAudit(tx, {
        workspaceId,
        userId,
        action: input.issueImmediately ? 'INVOICE_CREATED_ISSUED' : 'INVOICE_DRAFT_CREATED',
        entityType: 'invoices',
        entityId: id,
        afterData: {
          partnerId: input.partnerId,
          invoiceNumber,
          billingMode: input.billingMode,
          reconciliationIds: input.reconciliationIds,
          totalAmount: totals.totalAmount,
          status: initialStatus,
        },
      });
    });
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      throw new ConflictError(
        'Salah satu rekonsiliasi sudah ditagihkan pada tagihan aktif lain.'
      );
    }
    throw error;
  }

  return getInvoiceDetail(db, workspaceId, id);
}

export async function issueInvoice(
  db: AppDatabase,
  workspaceId: string,
  userId: string,
  id: string
): Promise<InvoiceDetailView> {
  const now = nowUtcIso();

  await runWriteTransaction(db, async (tx) => {
    const existing = await tx
      .select()
      .from(invoices)
      .where(and(eq(invoices.id, id), eq(invoices.workspaceId, workspaceId)))
      .get();
    if (!existing) {
      throw new NotFoundError('Tagihan tidak ditemukan.');
    }
    if (existing.status !== 'DRAFT') {
      throw new ConflictError('Hanya tagihan berstatus Draft yang dapat diterbitkan.');
    }

    const invoiceNumber = await nextDocumentNumber(tx, workspaceId, 'INV');
    const nextStatus: InvoiceStatus = existing.totalAmount === 0 ? 'PAID' : 'ISSUED';

    await tx
      .update(invoices)
      .set({
        invoiceNumber,
        status: nextStatus,
        issuedAt: now,
        updatedAt: now,
      })
      .where(and(eq(invoices.id, id), eq(invoices.workspaceId, workspaceId)))
      .run();

    await recordAudit(tx, {
      workspaceId,
      userId,
      action: 'INVOICE_ISSUED',
      entityType: 'invoices',
      entityId: id,
      beforeData: { status: 'DRAFT' },
      afterData: { status: nextStatus, invoiceNumber },
    });
  });

  return getInvoiceDetail(db, workspaceId, id);
}

export async function voidInvoice(
  db: AppDatabase,
  workspaceId: string,
  userId: string,
  id: string,
  input: VoidInvoiceInput
): Promise<InvoiceDetailView> {
  const now = nowUtcIso();

  await runWriteTransaction(db, async (tx) => {
    const existing = await tx
      .select()
      .from(invoices)
      .where(and(eq(invoices.id, id), eq(invoices.workspaceId, workspaceId)))
      .get();
    if (!existing) {
      throw new NotFoundError('Tagihan tidak ditemukan.');
    }
    if (existing.status === 'VOIDED') {
      throw new ConflictError('Tagihan ini sudah dibatalkan (void).');
    }

    const paidMap = await getRecordedPaidMap(tx, [id]);
    const paidAmount = paidMap.get(id) ?? 0;
    if (paidAmount > 0) {
      throw new ConflictError(
        'Tagihan tidak dapat dibatalkan karena sudah memiliki alokasi pembayaran aktif. Balikkan pembayaran terkait terlebih dahulu.'
      );
    }

    await tx
      .update(invoices)
      .set({
        status: 'VOIDED',
        voidReason: input.reason,
        voidedAt: now,
        updatedAt: now,
      })
      .where(and(eq(invoices.id, id), eq(invoices.workspaceId, workspaceId)))
      .run();

    // Release locked reconciliations so they can be billed in a corrected invoice
    await tx
      .update(invoiceReconciliations)
      .set({ isActive: false })
      .where(eq(invoiceReconciliations.invoiceId, id))
      .run();

    await recordAudit(tx, {
      workspaceId,
      userId,
      action: 'INVOICE_VOIDED',
      entityType: 'invoices',
      entityId: id,
      beforeData: { status: existing.status, invoiceNumber: existing.invoiceNumber },
      afterData: { status: 'VOIDED', invoiceNumber: existing.invoiceNumber },
      reason: input.reason,
    });
  });

  return getInvoiceDetail(db, workspaceId, id);
}
