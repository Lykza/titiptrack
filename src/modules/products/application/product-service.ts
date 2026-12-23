import { randomUUID } from 'node:crypto';
import { and, asc, eq, like, ne, or } from 'drizzle-orm';
import { runWriteTransaction, type AppDatabase } from '@/db';
import {
  consignmentItems,
  partnerProducts,
  products,
  reconciliationItems,
  returnRecords,
  stockLedger,
  type ProductRecord,
} from '@/db/schema';
import { nowUtcIso } from '@/lib/date';
import { ConflictError, NotFoundError } from '@/lib/errors';
import { percentToBps } from '@/lib/money';
import { recordAudit } from '@/modules/audit/application/audit-service';
import { assertCanCreateProduct } from '@/modules/plans/application/plan-service';
import type { ProductFormInput } from '../domain/validation';

export interface ProductListFilter {
  search?: string;
  status?: 'ALL' | 'ACTIVE' | 'INACTIVE';
}

export async function listProducts(
  db: AppDatabase,
  workspaceId: string,
  filter: ProductListFilter = {}
): Promise<ProductRecord[]> {
  const conditions = [eq(products.workspaceId, workspaceId)];

  if (filter.status === 'ACTIVE') {
    conditions.push(eq(products.isActive, true));
  } else if (filter.status === 'INACTIVE') {
    conditions.push(eq(products.isActive, false));
  }

  const term = filter.search?.trim();
  if (term) {
    const pattern = `%${term}%`;
    conditions.push(or(like(products.name, pattern), like(products.sku, pattern))!);
  }

  return db
    .select()
    .from(products)
    .where(and(...conditions))
    .orderBy(asc(products.name))
    .all();
}

export async function getProductById(
  db: AppDatabase,
  workspaceId: string,
  id: string
): Promise<ProductRecord> {
  const row = await db
    .select()
    .from(products)
    .where(and(eq(products.id, id), eq(products.workspaceId, workspaceId)))
    .get();
  if (!row) {
    throw new NotFoundError('Produk tidak ditemukan.');
  }
  return row;
}

export async function createProduct(
  db: AppDatabase,
  workspaceId: string,
  userId: string,
  input: ProductFormInput
): Promise<ProductRecord> {
  const now = nowUtcIso();
  const id = randomUUID();
  const commissionBps = percentToBps(input.defaultCommissionPercent);

  await runWriteTransaction(db, async (tx) => {
    await assertCanCreateProduct(tx, workspaceId);

    if (input.sku) {
      const duplicate = await tx
        .select({ id: products.id })
        .from(products)
        .where(and(eq(products.workspaceId, workspaceId), eq(products.sku, input.sku)))
        .get();
      if (duplicate) {
        throw new ConflictError(`SKU "${input.sku}" sudah digunakan produk lain.`);
      }
    }

    await tx
      .insert(products)
      .values({
        id,
        workspaceId,
        name: input.name,
        sku: input.sku,
        defaultSellingPrice: input.defaultSellingPrice,
        defaultCommissionBps: commissionBps,
        defaultDamageCharge: input.defaultDamageCharge ?? null,
        defaultLossCharge: input.defaultLossCharge ?? null,
        unit: input.unit,
        isActive: true,
        createdAt: now,
        updatedAt: now,
      })
      .run();

    await recordAudit(tx, {
      workspaceId,
      userId,
      action: 'PRODUCT_CREATED',
      entityType: 'products',
      entityId: id,
      afterData: {
        name: input.name,
        sku: input.sku,
        defaultSellingPrice: input.defaultSellingPrice,
        defaultCommissionBps: commissionBps,
        defaultDamageCharge: input.defaultDamageCharge ?? null,
        defaultLossCharge: input.defaultLossCharge ?? null,
        unit: input.unit,
      },
    });
  });

  return getProductById(db, workspaceId, id);
}

export async function updateProduct(
  db: AppDatabase,
  workspaceId: string,
  userId: string,
  id: string,
  input: ProductFormInput
): Promise<ProductRecord> {
  const commissionBps = percentToBps(input.defaultCommissionPercent);
  const now = nowUtcIso();

  await runWriteTransaction(db, async (tx) => {
    const existing = await tx
      .select()
      .from(products)
      .where(and(eq(products.id, id), eq(products.workspaceId, workspaceId)))
      .get();
    if (!existing) {
      throw new NotFoundError('Produk tidak ditemukan.');
    }

    if (input.sku) {
      const duplicate = await tx
        .select({ id: products.id })
        .from(products)
        .where(
          and(
            eq(products.workspaceId, workspaceId),
            eq(products.sku, input.sku),
            ne(products.id, id)
          )
        )
        .get();
      if (duplicate) {
        throw new ConflictError(`SKU "${input.sku}" sudah digunakan produk lain.`);
      }
    }

    await tx
      .update(products)
      .set({
        name: input.name,
        sku: input.sku,
        defaultSellingPrice: input.defaultSellingPrice,
        defaultCommissionBps: commissionBps,
        defaultDamageCharge: input.defaultDamageCharge ?? null,
        defaultLossCharge: input.defaultLossCharge ?? null,
        unit: input.unit,
        updatedAt: now,
      })
      .where(and(eq(products.id, id), eq(products.workspaceId, workspaceId)))
      .run();

    await recordAudit(tx, {
      workspaceId,
      userId,
      action: 'PRODUCT_UPDATED',
      entityType: 'products',
      entityId: id,
      beforeData: {
        name: existing.name,
        sku: existing.sku,
        defaultSellingPrice: existing.defaultSellingPrice,
        defaultCommissionBps: existing.defaultCommissionBps,
        unit: existing.unit,
      },
      afterData: {
        name: input.name,
        sku: input.sku,
        defaultSellingPrice: input.defaultSellingPrice,
        defaultCommissionBps: commissionBps,
        unit: input.unit,
      },
    });
  });

  return getProductById(db, workspaceId, id);
}

export async function setProductActive(
  db: AppDatabase,
  workspaceId: string,
  userId: string,
  id: string,
  isActive: boolean
): Promise<ProductRecord> {
  const now = nowUtcIso();

  await runWriteTransaction(db, async (tx) => {
    const existing = await tx
      .select()
      .from(products)
      .where(and(eq(products.id, id), eq(products.workspaceId, workspaceId)))
      .get();
    if (!existing) {
      throw new NotFoundError('Produk tidak ditemukan.');
    }

    await tx
      .update(products)
      .set({ isActive, updatedAt: now })
      .where(and(eq(products.id, id), eq(products.workspaceId, workspaceId)))
      .run();

    await recordAudit(tx, {
      workspaceId,
      userId,
      action: isActive ? 'PRODUCT_REACTIVATED' : 'PRODUCT_DEACTIVATED',
      entityType: 'products',
      entityId: id,
      beforeData: { isActive: existing.isActive },
      afterData: { isActive },
    });
  });

  return getProductById(db, workspaceId, id);
}

export async function deleteProduct(
  db: AppDatabase,
  workspaceId: string,
  userId: string,
  id: string
): Promise<void> {
  await runWriteTransaction(db, async (tx) => {
    const existing = await tx
      .select()
      .from(products)
      .where(and(eq(products.id, id), eq(products.workspaceId, workspaceId)))
      .get();
    if (!existing) {
      throw new NotFoundError('Produk tidak ditemukan.');
    }

    const [hasOverride, hasConsignment, hasReconciliation, hasReturn, hasLedger] =
      await Promise.all([
        tx.select({ id: partnerProducts.id }).from(partnerProducts).where(eq(partnerProducts.productId, id)).get(),
        tx.select({ id: consignmentItems.id }).from(consignmentItems).where(eq(consignmentItems.productId, id)).get(),
        tx.select({ id: reconciliationItems.id }).from(reconciliationItems).where(eq(reconciliationItems.productId, id)).get(),
        tx.select({ id: returnRecords.id }).from(returnRecords).where(eq(returnRecords.productId, id)).get(),
        tx.select({ id: stockLedger.id }).from(stockLedger).where(eq(stockLedger.productId, id)).get(),
      ]);

    if (hasOverride || hasConsignment || hasReconciliation || hasReturn || hasLedger) {
      throw new ConflictError(
        'Produk tidak dapat dihapus karena sudah dipakai dalam transaksi atau ketentuan khusus. Gunakan tombol Nonaktifkan agar histori tetap aman.'
      );
    }

    await tx
      .delete(products)
      .where(and(eq(products.id, id), eq(products.workspaceId, workspaceId)))
      .run();

    await recordAudit(tx, {
      workspaceId,
      userId,
      action: 'PRODUCT_DELETED',
      entityType: 'products',
      entityId: id,
      beforeData: {
        name: existing.name,
        sku: existing.sku,
        defaultSellingPrice: existing.defaultSellingPrice,
      },
    });
  });
}
