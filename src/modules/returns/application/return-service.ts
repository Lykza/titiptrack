import { randomUUID } from 'node:crypto';
import { and, desc, eq } from 'drizzle-orm';
import { runWriteTransaction, type AppDatabase } from '@/db';
import {
  partners,
  products,
  reconciliationItems,
  reconciliations,
  returnRecords,
  users,
  type ReturnRecord,
} from '@/db/schema';
import { nowUtcIso } from '@/lib/date';
import { ConflictError, NotFoundError, ValidationError } from '@/lib/errors';
import { recordAudit } from '@/modules/audit/application/audit-service';
import {
  appendStockMovement,
  getPartnerProductStock,
} from '@/modules/inventory/application/ledger-service';
import type { CreateReturnRecordInput } from '../domain/validation';

export type ReturnStatus = ReturnRecord['status'];

export interface ReturnListItem {
  id: string;
  partnerId: string;
  partnerName: string;
  productId: string;
  productName: string;
  productUnit: string;
  reconciliationItemId: string | null;
  reconciliationId: string | null;
  reconciliationReference: string | null;
  quantity: number;
  condition: string;
  status: ReturnStatus;
  reportedAt: string;
  receivedAt: string | null;
  receivedByName: string | null;
  notes: string;
}

export interface ReturnListFilter {
  partnerId?: string;
  status?: 'ALL' | ReturnStatus;
}

export async function listReturns(
  db: AppDatabase,
  workspaceId: string,
  filter: ReturnListFilter = {}
): Promise<ReturnListItem[]> {
  const conditions = [eq(returnRecords.workspaceId, workspaceId)];
  if (filter.partnerId) {
    conditions.push(eq(returnRecords.partnerId, filter.partnerId));
  }
  if (filter.status && filter.status !== 'ALL') {
    conditions.push(eq(returnRecords.status, filter.status));
  }

  return db
    .select({
      id: returnRecords.id,
      partnerId: returnRecords.partnerId,
      partnerName: partners.name,
      productId: returnRecords.productId,
      productName: products.name,
      productUnit: products.unit,
      reconciliationItemId: returnRecords.reconciliationItemId,
      reconciliationId: reconciliations.id,
      reconciliationReference: reconciliations.referenceNumber,
      quantity: returnRecords.quantity,
      condition: returnRecords.condition,
      status: returnRecords.status,
      reportedAt: returnRecords.reportedAt,
      receivedAt: returnRecords.receivedAt,
      receivedByName: users.name,
      notes: returnRecords.notes,
    })
    .from(returnRecords)
    .innerJoin(partners, eq(returnRecords.partnerId, partners.id))
    .innerJoin(products, eq(returnRecords.productId, products.id))
    .leftJoin(reconciliationItems, eq(returnRecords.reconciliationItemId, reconciliationItems.id))
    .leftJoin(reconciliations, eq(reconciliationItems.reconciliationId, reconciliations.id))
    .leftJoin(users, eq(returnRecords.receivedBy, users.id))
    .where(and(...conditions))
    .orderBy(desc(returnRecords.reportedAt), desc(returnRecords.createdAt))
    .all();
}

export async function reportStandaloneReturn(
  db: AppDatabase,
  workspaceId: string,
  userId: string,
  input: CreateReturnRecordInput
): Promise<ReturnListItem> {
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
    if (!partner.isActive) {
      throw new ValidationError('Toko mitra sedang nonaktif.');
    }

    const product = await tx
      .select()
      .from(products)
      .where(and(eq(products.id, input.productId), eq(products.workspaceId, workspaceId)))
      .get();
    if (!product) {
      throw new NotFoundError('Produk tidak ditemukan.');
    }

    const availableAtPartner = await getPartnerProductStock(
      tx,
      workspaceId,
      input.partnerId,
      input.productId
    );
    if (availableAtPartner < input.quantity) {
      throw new ConflictError(
        `Stok "${product.name}" di toko mitra hanya ${availableAtPartner} ${product.unit}, tidak cukup untuk retur ${input.quantity}.`
      );
    }

    await tx
      .insert(returnRecords)
      .values({
        id,
        workspaceId,
        partnerId: input.partnerId,
        reconciliationItemId: null,
        productId: input.productId,
        quantity: input.quantity,
        condition: input.condition,
        status: 'IN_TRANSIT',
        reportedAt: now,
        receivedAt: null,
        receivedBy: null,
        notes: input.notes,
        createdBy: userId,
        createdAt: now,
        updatedAt: now,
      })
      .run();

    await appendStockMovement(tx, {
      workspaceId,
      partnerId: input.partnerId,
      productId: input.productId,
      sourceType: 'RETURN_TRANSIT_IN',
      sourceId: id,
      locationFrom: 'PARTNER',
      locationTo: 'RETURN_TRANSIT',
      quantity: input.quantity,
      occurredAt: now,
      createdBy: userId,
      notes: `Retur dilaporkan (${input.condition})${input.notes ? ` — ${input.notes}` : ''}`,
    });

    await recordAudit(tx, {
      workspaceId,
      userId,
      action: 'RETURN_REPORTED',
      entityType: 'return_records',
      entityId: id,
      afterData: {
        partnerId: input.partnerId,
        productId: input.productId,
        quantity: input.quantity,
        condition: input.condition,
        status: 'IN_TRANSIT',
      },
    });
  });

  const rows = await listReturns(db, workspaceId);
  const created = rows.find((r) => r.id === id);
  if (!created) throw new NotFoundError('Catatan retur tidak ditemukan.');
  return created;
}

export async function receiveReturn(
  db: AppDatabase,
  workspaceId: string,
  userId: string,
  id: string,
  notes = ''
): Promise<ReturnListItem> {
  const now = nowUtcIso();

  await runWriteTransaction(db, async (tx) => {
    const existing = await tx
      .select()
      .from(returnRecords)
      .where(and(eq(returnRecords.id, id), eq(returnRecords.workspaceId, workspaceId)))
      .get();
    if (!existing) {
      throw new NotFoundError('Catatan retur tidak ditemukan.');
    }
    if (existing.status !== 'IN_TRANSIT') {
      throw new ConflictError(
        existing.status === 'RECEIVED'
          ? 'Retur ini sudah diterima oleh produsen.'
          : 'Retur yang sudah dibatalkan tidak dapat diterima.'
      );
    }

    const updatedNotes = notes
      ? existing.notes
        ? `${existing.notes} | Diterima: ${notes}`
        : `Diterima: ${notes}`
      : existing.notes;

    await tx
      .update(returnRecords)
      .set({
        status: 'RECEIVED',
        receivedAt: now,
        receivedBy: userId,
        notes: updatedNotes,
        updatedAt: now,
      })
      .where(and(eq(returnRecords.id, id), eq(returnRecords.workspaceId, workspaceId)))
      .run();

    await appendStockMovement(tx, {
      workspaceId,
      partnerId: existing.partnerId,
      productId: existing.productId,
      sourceType: 'RETURN_RECEIVED',
      sourceId: id,
      locationFrom: 'RETURN_TRANSIT',
      locationTo: 'PRODUCER',
      quantity: existing.quantity,
      occurredAt: now,
      createdBy: userId,
      notes: `Penerimaan fisik retur (${existing.condition})${notes ? ` — ${notes}` : ''}`,
    });

    await recordAudit(tx, {
      workspaceId,
      userId,
      action: 'RETURN_RECEIVED',
      entityType: 'return_records',
      entityId: id,
      beforeData: { status: 'IN_TRANSIT' },
      afterData: { status: 'RECEIVED', quantity: existing.quantity },
    });
  });

  const rows = await listReturns(db, workspaceId);
  const updated = rows.find((r) => r.id === id);
  if (!updated) throw new NotFoundError('Catatan retur tidak ditemukan.');
  return updated;
}

export async function cancelReturnInTransit(
  db: AppDatabase,
  workspaceId: string,
  userId: string,
  id: string,
  reason: string
): Promise<ReturnListItem> {
  const now = nowUtcIso();

  await runWriteTransaction(db, async (tx) => {
    const existing = await tx
      .select()
      .from(returnRecords)
      .where(and(eq(returnRecords.id, id), eq(returnRecords.workspaceId, workspaceId)))
      .get();
    if (!existing) {
      throw new NotFoundError('Catatan retur tidak ditemukan.');
    }
    if (existing.status !== 'IN_TRANSIT') {
      throw new ConflictError('Hanya retur berstatus Transit Retur yang dapat dibatalkan.');
    }
    if (existing.reconciliationItemId) {
      throw new ConflictError(
        'Retur yang berasal dari rekonsiliasi final harus dibatalkan melalui pembalikan rekonsiliasi terkait.'
      );
    }

    await tx
      .update(returnRecords)
      .set({
        status: 'CANCELLED',
        notes: existing.notes ? `${existing.notes} | Dibatalkan: ${reason}` : `Dibatalkan: ${reason}`,
        updatedAt: now,
      })
      .where(and(eq(returnRecords.id, id), eq(returnRecords.workspaceId, workspaceId)))
      .run();

    await appendStockMovement(tx, {
      workspaceId,
      partnerId: existing.partnerId,
      productId: existing.productId,
      sourceType: 'ADJUSTMENT',
      sourceId: id,
      locationFrom: 'RETURN_TRANSIT',
      locationTo: 'PARTNER',
      quantity: existing.quantity,
      occurredAt: now,
      createdBy: userId,
      notes: `Pembatalan retur transit: ${reason}`,
    });

    await recordAudit(tx, {
      workspaceId,
      userId,
      action: 'RETURN_CANCELLED',
      entityType: 'return_records',
      entityId: id,
      beforeData: { status: 'IN_TRANSIT' },
      afterData: { status: 'CANCELLED', quantity: existing.quantity },
      reason,
    });
  });

  const rows = await listReturns(db, workspaceId);
  const updated = rows.find((r) => r.id === id);
  if (!updated) throw new NotFoundError('Catatan retur tidak ditemukan.');
  return updated;
}
