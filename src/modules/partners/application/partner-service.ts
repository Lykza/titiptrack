import { randomUUID } from 'node:crypto';
import { and, asc, desc, eq, inArray, like, ne, or, sql } from 'drizzle-orm';
import { runWriteTransaction, type AppDatabase } from '@/db';
import {
  consignments,
  invoices,
  partnerAgreements,
  partnerProducts,
  partners,
  paymentAllocations,
  payments,
  products,
  reconciliations,
  returnRecords,
  stockLedger,
  type ConsignmentRecord,
  type InvoiceRecord,
  type PartnerAgreementRecord,
  type PartnerRecord,
  type ReconciliationRecord,
} from '@/db/schema';
import { nowUtcIso } from '@/lib/date';
import { ConflictError, NotFoundError } from '@/lib/errors';
import { recordAudit } from '@/modules/audit/application/audit-service';
import { assertCanCreatePartner } from '@/modules/plans/application/plan-service';
import type { PartnerFormInput } from '../domain/validation';
import { normalizeWhatsappNumber } from '../domain/whatsapp';

export interface PartnerListItem extends PartnerRecord {
  activeAgreement: {
    id: string;
    versionNumber: number;
    paymentMode: 'PER_RECONCILIATION' | 'COMBINED';
    effectiveFrom: string;
  } | null;
}

export interface PartnerProductOverrideView {
  id: string;
  partnerId: string;
  productId: string;
  productName: string;
  productUnit: string;
  defaultSellingPrice: number;
  defaultCommissionBps: number;
  defaultDamageCharge: number | null;
  defaultLossCharge: number | null;
  sellingPrice: number | null;
  commissionBps: number | null;
  damageChargeValue: number | null;
  lossChargeValue: number | null;
  effectiveFrom: string;
  effectiveUntil: string | null;
  isActive: boolean;
}

export interface PartnerDetailSummary {
  partnerStockUnits: number;
  returnTransitUnits: number;
  openInvoicesCount: number;
  totalBilledAmount: number;
  totalPaidAmount: number;
  totalOutstandingAmount: number;
}

export interface PartnerDetailView {
  partner: PartnerRecord;
  activeAgreement: PartnerAgreementRecord | null;
  agreementHistory: PartnerAgreementRecord[];
  productOverrides: PartnerProductOverrideView[];
  summary: PartnerDetailSummary;
  recentConsignments: {
    id: string;
    referenceNumber: string | null;
    consignmentDate: string;
    status: ConsignmentRecord['status'];
  }[];
  recentReconciliations: {
    id: string;
    referenceNumber: string | null;
    periodStart: string;
    periodEnd: string;
    status: ReconciliationRecord['status'];
  }[];
  recentInvoices: {
    id: string;
    invoiceNumber: string | null;
    issueDate: string;
    totalAmount: number;
    outstandingAmount: number;
    status: InvoiceRecord['status'];
  }[];
  recentPayments: {
    id: string;
    paymentNumber: string;
    paymentDate: string;
    amount: number;
    paymentMethod: string;
    status: string;
  }[];
}

export interface PartnerListFilter {
  search?: string;
  status?: 'ALL' | 'ACTIVE' | 'INACTIVE';
}

export async function listPartners(
  db: AppDatabase,
  workspaceId: string,
  filter: PartnerListFilter = {}
): Promise<PartnerListItem[]> {
  const conditions = [eq(partners.workspaceId, workspaceId)];

  if (filter.status === 'ACTIVE') {
    conditions.push(eq(partners.isActive, true));
  } else if (filter.status === 'INACTIVE') {
    conditions.push(eq(partners.isActive, false));
  }

  const term = filter.search?.trim();
  if (term) {
    const pattern = `%${term}%`;
    conditions.push(or(like(partners.name, pattern), like(partners.whatsappNumber, pattern))!);
  }

  const partnerRows = await db
    .select()
    .from(partners)
    .where(and(...conditions))
    .orderBy(asc(partners.name))
    .all();

  const activeAgreements = await db
    .select({
      id: partnerAgreements.id,
      partnerId: partnerAgreements.partnerId,
      versionNumber: partnerAgreements.versionNumber,
      paymentMode: partnerAgreements.paymentMode,
      effectiveFrom: partnerAgreements.effectiveFrom,
    })
    .from(partnerAgreements)
    .where(
      and(
        eq(partnerAgreements.workspaceId, workspaceId),
        eq(partnerAgreements.status, 'ACTIVE')
      )
    )
    .all();

  const agreementByPartner = new Map(activeAgreements.map((a) => [a.partnerId, a]));

  return partnerRows.map((p) => {
    const agr = agreementByPartner.get(p.id);
    return {
      ...p,
      activeAgreement: agr
        ? {
            id: agr.id,
            versionNumber: agr.versionNumber,
            paymentMode: agr.paymentMode,
            effectiveFrom: agr.effectiveFrom,
          }
        : null,
    };
  });
}

export async function getPartnerDetail(
  db: AppDatabase,
  workspaceId: string,
  id: string
): Promise<PartnerDetailView> {
  const partner = await db
    .select()
    .from(partners)
    .where(and(eq(partners.id, id), eq(partners.workspaceId, workspaceId)))
    .get();
  if (!partner) {
    throw new NotFoundError('Toko mitra tidak ditemukan.');
  }

  const agreementHistory = await db
    .select()
    .from(partnerAgreements)
    .where(and(eq(partnerAgreements.workspaceId, workspaceId), eq(partnerAgreements.partnerId, id)))
    .orderBy(desc(partnerAgreements.versionNumber))
    .all();

  const activeAgreement = agreementHistory.find((a) => a.status === 'ACTIVE') ?? null;

  const overrideRows = await db
    .select({
      id: partnerProducts.id,
      partnerId: partnerProducts.partnerId,
      productId: partnerProducts.productId,
      productName: products.name,
      productUnit: products.unit,
      defaultSellingPrice: products.defaultSellingPrice,
      defaultCommissionBps: products.defaultCommissionBps,
      defaultDamageCharge: products.defaultDamageCharge,
      defaultLossCharge: products.defaultLossCharge,
      sellingPrice: partnerProducts.sellingPrice,
      commissionBps: partnerProducts.commissionBps,
      damageChargeValue: partnerProducts.damageChargeValue,
      lossChargeValue: partnerProducts.lossChargeValue,
      effectiveFrom: partnerProducts.effectiveFrom,
      effectiveUntil: partnerProducts.effectiveUntil,
      isActive: partnerProducts.isActive,
    })
    .from(partnerProducts)
    .innerJoin(products, eq(partnerProducts.productId, products.id))
    .where(and(eq(partnerProducts.partnerId, id), eq(partnerProducts.isActive, true)))
    .orderBy(asc(products.name))
    .all();

  const [stockAgg, partnerInvoices, recentConsignments, recentReconciliations, recentPayments] =
    await Promise.all([
      db
        .select({
          partnerUnits: sql<number>`COALESCE(SUM(CASE WHEN ${stockLedger.locationTo} = 'PARTNER' THEN ${stockLedger.quantity} WHEN ${stockLedger.locationFrom} = 'PARTNER' THEN -${stockLedger.quantity} ELSE 0 END), 0)`,
          transitUnits: sql<number>`COALESCE(SUM(CASE WHEN ${stockLedger.locationTo} = 'RETURN_TRANSIT' THEN ${stockLedger.quantity} WHEN ${stockLedger.locationFrom} = 'RETURN_TRANSIT' THEN -${stockLedger.quantity} ELSE 0 END), 0)`,
        })
        .from(stockLedger)
        .where(eq(stockLedger.partnerId, id))
        .get(),
      db
        .select({
          id: invoices.id,
          invoiceNumber: invoices.invoiceNumber,
          issueDate: invoices.issueDate,
          totalAmount: invoices.totalAmount,
          status: invoices.status,
        })
        .from(invoices)
        .where(
          and(
            eq(invoices.partnerId, id),
            ne(invoices.status, 'DRAFT'),
            ne(invoices.status, 'VOIDED')
          )
        )
        .orderBy(desc(invoices.issueDate), desc(invoices.createdAt))
        .all(),
      db
        .select({
          id: consignments.id,
          referenceNumber: consignments.referenceNumber,
          consignmentDate: consignments.consignmentDate,
          status: consignments.status,
        })
        .from(consignments)
        .where(eq(consignments.partnerId, id))
        .orderBy(desc(consignments.consignmentDate), desc(consignments.createdAt))
        .limit(10)
        .all(),
      db
        .select({
          id: reconciliations.id,
          referenceNumber: reconciliations.referenceNumber,
          periodStart: reconciliations.periodStart,
          periodEnd: reconciliations.periodEnd,
          status: reconciliations.status,
        })
        .from(reconciliations)
        .where(eq(reconciliations.partnerId, id))
        .orderBy(desc(reconciliations.periodEnd), desc(reconciliations.createdAt))
        .limit(10)
        .all(),
      db
        .select({
          id: payments.id,
          paymentNumber: payments.paymentNumber,
          paymentDate: payments.paymentDate,
          amount: payments.amount,
          paymentMethod: payments.paymentMethod,
          status: payments.status,
        })
        .from(payments)
        .where(eq(payments.partnerId, id))
        .orderBy(desc(payments.paymentDate), desc(payments.createdAt))
        .limit(10)
        .all(),
    ]);

  const invoiceIds = partnerInvoices.map((inv) => inv.id);
  const paidRows =
    invoiceIds.length > 0
      ? await db
          .select({
            invoiceId: paymentAllocations.invoiceId,
            paid: sql<number>`COALESCE(SUM(${paymentAllocations.allocatedAmount}), 0)`,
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
          .all()
      : [];

  const paidByInvoice = new Map(paidRows.map((r) => [r.invoiceId, Number(r.paid)]));

  let totalBilledAmount = 0;
  let totalPaidAmount = 0;
  let totalOutstandingAmount = 0;
  let openInvoicesCount = 0;

  const recentInvoices = partnerInvoices.slice(0, 10).map((inv) => {
    const paid = paidByInvoice.get(inv.id) ?? 0;
    const outstanding = Math.max(0, inv.totalAmount - paid);
    return {
      ...inv,
      outstandingAmount: outstanding,
    };
  });

  for (const inv of partnerInvoices) {
    const paid = paidByInvoice.get(inv.id) ?? 0;
    const outstanding = Math.max(0, inv.totalAmount - paid);
    totalBilledAmount += inv.totalAmount;
    totalPaidAmount += paid;
    totalOutstandingAmount += outstanding;
    if (inv.status === 'ISSUED' || inv.status === 'PARTIALLY_PAID') {
      openInvoicesCount += 1;
    }
  }

  return {
    partner,
    activeAgreement,
    agreementHistory,
    productOverrides: overrideRows,
    summary: {
      partnerStockUnits: Number(stockAgg?.partnerUnits ?? 0),
      returnTransitUnits: Number(stockAgg?.transitUnits ?? 0),
      openInvoicesCount,
      totalBilledAmount,
      totalPaidAmount,
      totalOutstandingAmount,
    },
    recentConsignments,
    recentReconciliations,
    recentInvoices,
    recentPayments,
  };
}

export async function createPartner(
  db: AppDatabase,
  workspaceId: string,
  userId: string,
  input: PartnerFormInput
): Promise<PartnerRecord> {
  const normalizedWa = normalizeWhatsappNumber(input.whatsappNumber);
  const now = nowUtcIso();
  const id = randomUUID();

  await runWriteTransaction(db, async (tx) => {
    await assertCanCreatePartner(tx, workspaceId);

    await tx
      .insert(partners)
      .values({
        id,
        workspaceId,
        name: input.name,
        address: input.address,
        whatsappNumber: normalizedWa,
        notes: input.notes,
        isActive: true,
        createdAt: now,
        updatedAt: now,
      })
      .run();

    await recordAudit(tx, {
      workspaceId,
      userId,
      action: 'PARTNER_CREATED',
      entityType: 'partners',
      entityId: id,
      afterData: {
        name: input.name,
        address: input.address,
        whatsappNumber: normalizedWa,
      },
    });
  });

  const created = await db
    .select()
    .from(partners)
    .where(and(eq(partners.id, id), eq(partners.workspaceId, workspaceId)))
    .get();
  if (!created) throw new NotFoundError('Toko mitra tidak ditemukan.');
  return created;
}

export async function updatePartner(
  db: AppDatabase,
  workspaceId: string,
  userId: string,
  id: string,
  input: PartnerFormInput
): Promise<PartnerRecord> {
  const normalizedWa = normalizeWhatsappNumber(input.whatsappNumber);
  const now = nowUtcIso();

  await runWriteTransaction(db, async (tx) => {
    const existing = await tx
      .select()
      .from(partners)
      .where(and(eq(partners.id, id), eq(partners.workspaceId, workspaceId)))
      .get();
    if (!existing) {
      throw new NotFoundError('Toko mitra tidak ditemukan.');
    }

    await tx
      .update(partners)
      .set({
        name: input.name,
        address: input.address,
        whatsappNumber: normalizedWa,
        notes: input.notes,
        updatedAt: now,
      })
      .where(and(eq(partners.id, id), eq(partners.workspaceId, workspaceId)))
      .run();

    await recordAudit(tx, {
      workspaceId,
      userId,
      action: 'PARTNER_UPDATED',
      entityType: 'partners',
      entityId: id,
      beforeData: {
        name: existing.name,
        address: existing.address,
        whatsappNumber: existing.whatsappNumber,
        notes: existing.notes,
      },
      afterData: {
        name: input.name,
        address: input.address,
        whatsappNumber: normalizedWa,
        notes: input.notes,
      },
    });
  });

  const updated = await db
    .select()
    .from(partners)
    .where(and(eq(partners.id, id), eq(partners.workspaceId, workspaceId)))
    .get();
  if (!updated) throw new NotFoundError('Toko mitra tidak ditemukan.');
  return updated;
}

export async function setPartnerActive(
  db: AppDatabase,
  workspaceId: string,
  userId: string,
  id: string,
  isActive: boolean
): Promise<PartnerRecord> {
  const now = nowUtcIso();

  await runWriteTransaction(db, async (tx) => {
    const existing = await tx
      .select()
      .from(partners)
      .where(and(eq(partners.id, id), eq(partners.workspaceId, workspaceId)))
      .get();
    if (!existing) {
      throw new NotFoundError('Toko mitra tidak ditemukan.');
    }

    await tx
      .update(partners)
      .set({ isActive, updatedAt: now })
      .where(and(eq(partners.id, id), eq(partners.workspaceId, workspaceId)))
      .run();

    await recordAudit(tx, {
      workspaceId,
      userId,
      action: isActive ? 'PARTNER_REACTIVATED' : 'PARTNER_DEACTIVATED',
      entityType: 'partners',
      entityId: id,
      beforeData: { isActive: existing.isActive },
      afterData: { isActive },
    });
  });

  const updated = await db
    .select()
    .from(partners)
    .where(and(eq(partners.id, id), eq(partners.workspaceId, workspaceId)))
    .get();
  if (!updated) throw new NotFoundError('Toko mitra tidak ditemukan.');
  return updated;
}

export async function deletePartner(
  db: AppDatabase,
  workspaceId: string,
  userId: string,
  id: string
): Promise<void> {
  await runWriteTransaction(db, async (tx) => {
    const existing = await tx
      .select()
      .from(partners)
      .where(and(eq(partners.id, id), eq(partners.workspaceId, workspaceId)))
      .get();
    if (!existing) {
      throw new NotFoundError('Toko mitra tidak ditemukan.');
    }

    const [
      hasAgreement,
      hasOverride,
      hasConsignment,
      hasLedger,
      hasReconciliation,
      hasReturn,
      hasInvoice,
      hasPayment,
    ] = await Promise.all([
      tx.select({ id: partnerAgreements.id }).from(partnerAgreements).where(eq(partnerAgreements.partnerId, id)).get(),
      tx.select({ id: partnerProducts.id }).from(partnerProducts).where(eq(partnerProducts.partnerId, id)).get(),
      tx.select({ id: consignments.id }).from(consignments).where(eq(consignments.partnerId, id)).get(),
      tx.select({ id: stockLedger.id }).from(stockLedger).where(eq(stockLedger.partnerId, id)).get(),
      tx.select({ id: reconciliations.id }).from(reconciliations).where(eq(reconciliations.partnerId, id)).get(),
      tx.select({ id: returnRecords.id }).from(returnRecords).where(eq(returnRecords.partnerId, id)).get(),
      tx.select({ id: invoices.id }).from(invoices).where(eq(invoices.partnerId, id)).get(),
      tx.select({ id: payments.id }).from(payments).where(eq(payments.partnerId, id)).get(),
    ]);

    if (
      hasAgreement ||
      hasOverride ||
      hasConsignment ||
      hasLedger ||
      hasReconciliation ||
      hasReturn ||
      hasInvoice ||
      hasPayment
    ) {
      throw new ConflictError(
        'Toko mitra tidak dapat dihapus karena sudah memiliki kesepakatan atau riwayat transaksi. Gunakan tombol Nonaktifkan agar histori tetap aman.'
      );
    }

    await tx
      .delete(partners)
      .where(and(eq(partners.id, id), eq(partners.workspaceId, workspaceId)))
      .run();

    await recordAudit(tx, {
      workspaceId,
      userId,
      action: 'PARTNER_DELETED',
      entityType: 'partners',
      entityId: id,
      beforeData: {
        name: existing.name,
        whatsappNumber: existing.whatsappNumber,
      },
    });
  });
}
