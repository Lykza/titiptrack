import { randomUUID } from 'node:crypto';
import { and, desc, eq, gte, inArray, lte } from 'drizzle-orm';
import { runWriteTransaction, type AppDatabase } from '@/db';
import {
  invoices,
  partners,
  paymentAllocations,
  payments,
  type PaymentRecord,
} from '@/db/schema';
import { nowUtcIso } from '@/lib/date';
import { ConflictError, NotFoundError, ValidationError } from '@/lib/errors';
import { nextDocumentNumber } from '@/lib/sequence';
import { recordAudit } from '@/modules/audit/application/audit-service';
import {
  computeInvoicePaymentStatus,
  validatePaymentAllocations,
} from '../domain/calculations';
import type { CreatePaymentInput, ReversePaymentInput } from '../domain/validation';
import { getRecordedPaidMap } from './invoice-service';

export type PaymentStatus = PaymentRecord['status'];

export interface PaymentAllocationView {
  id: string;
  invoiceId: string;
  invoiceNumber: string | null;
  invoiceTotalAmount: number;
  allocatedAmount: number;
}

export interface PaymentListItem extends PaymentRecord {
  partnerName: string;
  allocations: PaymentAllocationView[];
}

export interface PaymentListFilter {
  partnerId?: string;
  status?: 'ALL' | PaymentStatus;
  dateFrom?: string;
  dateTo?: string;
}

export async function listPayments(
  db: AppDatabase,
  workspaceId: string,
  filter: PaymentListFilter = {}
): Promise<PaymentListItem[]> {
  const conditions = [eq(payments.workspaceId, workspaceId)];
  if (filter.partnerId) {
    conditions.push(eq(payments.partnerId, filter.partnerId));
  }
  if (filter.status && filter.status !== 'ALL') {
    conditions.push(eq(payments.status, filter.status));
  }
  if (filter.dateFrom) {
    conditions.push(gte(payments.paymentDate, filter.dateFrom));
  }
  if (filter.dateTo) {
    conditions.push(lte(payments.paymentDate, filter.dateTo));
  }

  const rows = await db
    .select({
      payment: payments,
      partnerName: partners.name,
    })
    .from(payments)
    .innerJoin(partners, eq(payments.partnerId, partners.id))
    .where(conditions.length > 0 ? and(...conditions) : undefined)
    .orderBy(desc(payments.paymentDate), desc(payments.createdAt))
    .all();

  if (rows.length === 0) return [];

  const paymentIds = rows.map((r) => r.payment.id);
  const allocRows = await db
    .select({
      id: paymentAllocations.id,
      paymentId: paymentAllocations.paymentId,
      invoiceId: paymentAllocations.invoiceId,
      invoiceNumber: invoices.invoiceNumber,
      invoiceTotalAmount: invoices.totalAmount,
      allocatedAmount: paymentAllocations.allocatedAmount,
    })
    .from(paymentAllocations)
    .innerJoin(invoices, eq(paymentAllocations.invoiceId, invoices.id))
    .where(inArray(paymentAllocations.paymentId, paymentIds))
    .all();

  const allocMap = new Map<string, PaymentAllocationView[]>();
  for (const alloc of allocRows) {
    const arr = allocMap.get(alloc.paymentId) ?? [];
    arr.push({
      id: alloc.id,
      invoiceId: alloc.invoiceId,
      invoiceNumber: alloc.invoiceNumber,
      invoiceTotalAmount: alloc.invoiceTotalAmount,
      allocatedAmount: alloc.allocatedAmount,
    });
    allocMap.set(alloc.paymentId, arr);
  }

  return rows.map(({ payment, partnerName }) => ({
    ...payment,
    partnerName,
    allocations: allocMap.get(payment.id) ?? [],
  }));
}

export async function recordPayment(
  db: AppDatabase,
  workspaceId: string,
  userId: string,
  input: CreatePaymentInput
): Promise<PaymentListItem> {
  const id = randomUUID();
  const now = nowUtcIso();

  await runWriteTransaction(db, async (tx) => {
    const partner = await tx
      .select()
      .from(partners)
      .where(and(eq(partners.id, input.partnerId), eq(partners.workspaceId, workspaceId)))
      .get();
    if (!partner) {
      throw new NotFoundError('Toko mitra tidak ditemukan.');
    }

    const invoiceIds = input.allocations.map((a) => a.invoiceId);
    const invoiceRows = await tx
      .select()
      .from(invoices)
      .where(and(eq(invoices.workspaceId, workspaceId), inArray(invoices.id, invoiceIds)))
      .all();

    if (invoiceRows.length !== invoiceIds.length) {
      throw new NotFoundError('Salah satu tagihan tujuan tidak ditemukan.');
    }

    const invoiceMap = new Map(invoiceRows.map((inv) => [inv.id, inv]));
    const paidMap = await getRecordedPaidMap(tx, invoiceIds);

    const checkItems = input.allocations.map((alloc) => {
      const inv = invoiceMap.get(alloc.invoiceId)!;
      if (inv.partnerId !== input.partnerId) {
        throw new ValidationError(
          `Tagihan ${inv.invoiceNumber ?? inv.id} bukan milik toko mitra yang dipilih.`
        );
      }
      if (inv.status !== 'ISSUED' && inv.status !== 'PARTIALLY_PAID') {
        throw new ConflictError(
          `Tagihan ${inv.invoiceNumber ?? inv.id} berstatus ${inv.status} dan tidak dapat menerima pembayaran.`
        );
      }
      const alreadyPaid = paidMap.get(inv.id) ?? 0;
      const outstandingAmount = inv.totalAmount - alreadyPaid;
      return {
        invoiceId: inv.id,
        invoiceNumber: inv.invoiceNumber,
        outstandingAmount,
        allocatedAmount: alloc.allocatedAmount,
      };
    });

    validatePaymentAllocations(input.amount, checkItems);

    const paymentNumber = await nextDocumentNumber(tx, workspaceId, 'PAY');

    await tx
      .insert(payments)
      .values({
        id,
        workspaceId,
        partnerId: input.partnerId,
        paymentNumber,
        paymentDate: input.paymentDate,
        amount: input.amount,
        paymentMethod: input.paymentMethod,
        reference: input.reference,
        notes: input.notes,
        status: 'RECORDED',
        reversalReason: null,
        reversedAt: null,
        createdBy: userId,
        createdAt: now,
        updatedAt: now,
      })
      .run();

    for (const alloc of input.allocations) {
      await tx
        .insert(paymentAllocations)
        .values({
          id: randomUUID(),
          paymentId: id,
          invoiceId: alloc.invoiceId,
          allocatedAmount: alloc.allocatedAmount,
          createdAt: now,
          updatedAt: now,
        })
        .run();

      const inv = invoiceMap.get(alloc.invoiceId)!;
      const newPaid = (paidMap.get(inv.id) ?? 0) + alloc.allocatedAmount;
      const nextStatus = computeInvoicePaymentStatus(inv.totalAmount, newPaid);

      await tx
        .update(invoices)
        .set({ status: nextStatus, updatedAt: now })
        .where(and(eq(invoices.id, inv.id), eq(invoices.workspaceId, workspaceId)))
        .run();
    }

    await recordAudit(tx, {
      workspaceId,
      userId,
      action: 'PAYMENT_RECORDED',
      entityType: 'payments',
      entityId: id,
      afterData: {
        partnerId: input.partnerId,
        paymentNumber,
        amount: input.amount,
        paymentMethod: input.paymentMethod,
        allocations: input.allocations,
      },
    });
  });

  const rows = await listPayments(db, workspaceId);
  const created = rows.find((p) => p.id === id);
  if (!created) throw new NotFoundError('Data pembayaran tidak ditemukan.');
  return created;
}

export async function reversePayment(
  db: AppDatabase,
  workspaceId: string,
  userId: string,
  id: string,
  input: ReversePaymentInput
): Promise<PaymentListItem> {
  const now = nowUtcIso();

  await runWriteTransaction(db, async (tx) => {
    const existing = await tx
      .select()
      .from(payments)
      .where(and(eq(payments.id, id), eq(payments.workspaceId, workspaceId)))
      .get();
    if (!existing) {
      throw new NotFoundError('Data pembayaran tidak ditemukan.');
    }
    if (existing.status !== 'RECORDED') {
      throw new ConflictError('Pembayaran ini sudah dibalikkan sebelumnya.');
    }

    const allocs = await tx
      .select()
      .from(paymentAllocations)
      .where(eq(paymentAllocations.paymentId, id))
      .all();

    await tx
      .update(payments)
      .set({
        status: 'REVERSED',
        reversalReason: input.reason,
        reversedAt: now,
        updatedAt: now,
      })
      .where(and(eq(payments.id, id), eq(payments.workspaceId, workspaceId)))
      .run();

    const affectedInvoiceIds = allocs.map((a) => a.invoiceId);
    if (affectedInvoiceIds.length > 0) {
      const [invoiceRows, paidMap] = await Promise.all([
        tx
          .select()
          .from(invoices)
          .where(and(eq(invoices.workspaceId, workspaceId), inArray(invoices.id, affectedInvoiceIds)))
          .all(),
        getRecordedPaidMap(tx, affectedInvoiceIds),
      ]);

      for (const inv of invoiceRows) {
        if (inv.status === 'VOIDED' || inv.status === 'DRAFT') continue;
        const remainingPaid = paidMap.get(inv.id) ?? 0;
        const nextStatus = computeInvoicePaymentStatus(inv.totalAmount, remainingPaid);
        await tx
          .update(invoices)
          .set({ status: nextStatus, updatedAt: now })
          .where(and(eq(invoices.id, inv.id), eq(invoices.workspaceId, workspaceId)))
          .run();
      }
    }

    await recordAudit(tx, {
      workspaceId,
      userId,
      action: 'PAYMENT_REVERSED',
      entityType: 'payments',
      entityId: id,
      beforeData: { status: 'RECORDED', paymentNumber: existing.paymentNumber },
      afterData: { status: 'REVERSED', paymentNumber: existing.paymentNumber },
      reason: input.reason,
    });
  });

  const rows = await listPayments(db, workspaceId);
  const updated = rows.find((p) => p.id === id);
  if (!updated) throw new NotFoundError('Data pembayaran tidak ditemukan.');
  return updated;
}
