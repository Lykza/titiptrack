import { randomUUID } from 'node:crypto';
import { and, asc, desc, eq, gte, lte, or, sql } from 'drizzle-orm';
import { runWriteTransaction, type AppDatabase } from '@/db';
import {
  partners,
  products,
  stockLedger,
  users,
  type StockLedgerSourceType,
  type StockLocation,
} from '@/db/schema';
import { nowUtcIso, witaDateRangeToUtc } from '@/lib/date';
import { ConflictError, NotFoundError, ValidationError } from '@/lib/errors';
import { recordAudit } from '@/modules/audit/application/audit-service';
import type { CreateStockAdjustmentInput } from '../domain/validation';
import { appendStockMovement, getPartnerProductStock } from './ledger-service';

export interface PartnerStockPosition {
  partnerId: string;
  partnerName: string;
  partnerActive: boolean;
  productId: string;
  productName: string;
  productSku: string | null;
  productUnit: string;
  productActive: boolean;
  partnerQuantity: number;
  returnTransitQuantity: number;
  lastOccurredAt: string;
}

export interface ProducerProductStockSummary {
  productId: string;
  productName: string;
  productSku: string | null;
  productUnit: string;
  consignedOutQty: number;
  returnedToProducerQty: number;
  producerAdjustmentNetQty: number;
  netProducerMovementQty: number;
}

export interface InventoryPositionsResult {
  partnerPositions: PartnerStockPosition[];
  producerSummaries: ProducerProductStockSummary[];
  totals: {
    totalPartnerUnits: number;
    totalReturnTransitUnits: number;
    activePartnerProductPairs: number;
  };
}

export interface StockLedgerEntryView {
  id: string;
  partnerId: string | null;
  partnerName: string | null;
  productId: string;
  productName: string;
  productSku: string | null;
  productUnit: string;
  sourceType: StockLedgerSourceType;
  sourceId: string;
  locationFrom: StockLocation | null;
  locationTo: StockLocation | null;
  quantity: number;
  occurredAt: string;
  createdBy: string;
  createdByName: string;
  notes: string;
}

export interface InventoryPositionsFilter {
  partnerId?: string;
  productId?: string;
  search?: string;
  onlyNonZero?: boolean;
}

export interface StockLedgerFilter {
  partnerId?: string;
  productId?: string;
  location?: StockLocation;
  sourceType?: StockLedgerSourceType;
  dateFrom?: string;
  dateTo?: string;
  limit?: number;
}

export async function getInventoryPositions(
  db: AppDatabase,
  workspaceId: string,
  filter: InventoryPositionsFilter = {}
): Promise<InventoryPositionsResult> {
  const partnerConditions = [
    eq(stockLedger.workspaceId, workspaceId),
    sql`${stockLedger.partnerId} IS NOT NULL`,
  ];
  if (filter.partnerId) {
    partnerConditions.push(eq(stockLedger.partnerId, filter.partnerId));
  }
  if (filter.productId) {
    partnerConditions.push(eq(stockLedger.productId, filter.productId));
  }

  const rawPartnerRows = await db
    .select({
      partnerId: partners.id,
      partnerName: partners.name,
      partnerActive: partners.isActive,
      productId: products.id,
      productName: products.name,
      productSku: products.sku,
      productUnit: products.unit,
      productActive: products.isActive,
      partnerQuantity: sql<number>`COALESCE(SUM(CASE WHEN ${stockLedger.locationTo} = 'PARTNER' THEN ${stockLedger.quantity} WHEN ${stockLedger.locationFrom} = 'PARTNER' THEN -${stockLedger.quantity} ELSE 0 END), 0)`,
      returnTransitQuantity: sql<number>`COALESCE(SUM(CASE WHEN ${stockLedger.locationTo} = 'RETURN_TRANSIT' THEN ${stockLedger.quantity} WHEN ${stockLedger.locationFrom} = 'RETURN_TRANSIT' THEN -${stockLedger.quantity} ELSE 0 END), 0)`,
      lastOccurredAt: sql<string>`MAX(${stockLedger.occurredAt})`,
    })
    .from(stockLedger)
    .innerJoin(partners, eq(stockLedger.partnerId, partners.id))
    .innerJoin(products, eq(stockLedger.productId, products.id))
    .where(and(...partnerConditions))
    .groupBy(
      partners.id,
      partners.name,
      partners.isActive,
      products.id,
      products.name,
      products.sku,
      products.unit,
      products.isActive
    )
    .orderBy(asc(partners.name), asc(products.name))
    .all();

  const searchTerm = filter.search?.trim().toLowerCase() ?? '';

  const partnerPositions: PartnerStockPosition[] = rawPartnerRows
    .map((r) => ({
      ...r,
      partnerQuantity: Number(r.partnerQuantity),
      returnTransitQuantity: Number(r.returnTransitQuantity),
    }))
    .filter((r) => {
      if (filter.onlyNonZero && r.partnerQuantity === 0 && r.returnTransitQuantity === 0) {
        return false;
      }
      if (!searchTerm) return true;
      return (
        r.partnerName.toLowerCase().includes(searchTerm) ||
        r.productName.toLowerCase().includes(searchTerm) ||
        (r.productSku?.toLowerCase().includes(searchTerm) ?? false)
      );
    });

  const producerConditions = [eq(stockLedger.workspaceId, workspaceId)];
  if (filter.productId) {
    producerConditions.push(eq(stockLedger.productId, filter.productId));
  }

  const rawProducerRows = await db
    .select({
      productId: products.id,
      productName: products.name,
      productSku: products.sku,
      productUnit: products.unit,
      consignedOutQty: sql<number>`COALESCE(SUM(CASE WHEN ${stockLedger.locationFrom} = 'PRODUCER' AND ${stockLedger.sourceType} = 'CONSIGNMENT' THEN ${stockLedger.quantity} WHEN ${stockLedger.locationTo} = 'PRODUCER' AND ${stockLedger.sourceType} = 'CONSIGNMENT_REVERSAL' THEN -${stockLedger.quantity} ELSE 0 END), 0)`,
      returnedToProducerQty: sql<number>`COALESCE(SUM(CASE WHEN ${stockLedger.locationTo} = 'PRODUCER' AND ${stockLedger.sourceType} = 'RETURN_RECEIVED' THEN ${stockLedger.quantity} ELSE 0 END), 0)`,
      producerAdjustmentNetQty: sql<number>`COALESCE(SUM(CASE WHEN ${stockLedger.sourceType} = 'ADJUSTMENT' AND ${stockLedger.locationTo} = 'PRODUCER' THEN ${stockLedger.quantity} WHEN ${stockLedger.sourceType} = 'ADJUSTMENT' AND ${stockLedger.locationFrom} = 'PRODUCER' THEN -${stockLedger.quantity} ELSE 0 END), 0)`,
      netProducerMovementQty: sql<number>`COALESCE(SUM(CASE WHEN ${stockLedger.locationTo} = 'PRODUCER' THEN ${stockLedger.quantity} WHEN ${stockLedger.locationFrom} = 'PRODUCER' THEN -${stockLedger.quantity} ELSE 0 END), 0)`,
    })
    .from(stockLedger)
    .innerJoin(products, eq(stockLedger.productId, products.id))
    .where(and(...producerConditions))
    .groupBy(products.id, products.name, products.sku, products.unit)
    .orderBy(asc(products.name))
    .all();

  const producerSummaries: ProducerProductStockSummary[] = rawProducerRows
    .map((r) => ({
      ...r,
      consignedOutQty: Number(r.consignedOutQty),
      returnedToProducerQty: Number(r.returnedToProducerQty),
      producerAdjustmentNetQty: Number(r.producerAdjustmentNetQty),
      netProducerMovementQty: Number(r.netProducerMovementQty),
    }))
    .filter((r) => {
      if (!searchTerm) return true;
      return (
        r.productName.toLowerCase().includes(searchTerm) ||
        (r.productSku?.toLowerCase().includes(searchTerm) ?? false)
      );
    });

  let totalPartnerUnits = 0;
  let totalReturnTransitUnits = 0;
  let activePartnerProductPairs = 0;

  for (const pos of partnerPositions) {
    totalPartnerUnits += pos.partnerQuantity;
    totalReturnTransitUnits += pos.returnTransitQuantity;
    if (pos.partnerQuantity > 0 || pos.returnTransitQuantity > 0) {
      activePartnerProductPairs += 1;
    }
  }

  return {
    partnerPositions,
    producerSummaries,
    totals: {
      totalPartnerUnits,
      totalReturnTransitUnits,
      activePartnerProductPairs,
    },
  };
}

export async function listStockLedger(
  db: AppDatabase,
  workspaceId: string,
  filter: StockLedgerFilter = {}
): Promise<StockLedgerEntryView[]> {
  const conditions = [eq(stockLedger.workspaceId, workspaceId)];

  if (filter.partnerId) {
    conditions.push(eq(stockLedger.partnerId, filter.partnerId));
  }
  if (filter.productId) {
    conditions.push(eq(stockLedger.productId, filter.productId));
  }
  if (filter.location) {
    const locOr = or(
      eq(stockLedger.locationFrom, filter.location),
      eq(stockLedger.locationTo, filter.location)
    );
    if (locOr) conditions.push(locOr);
  }
  if (filter.sourceType) {
    conditions.push(eq(stockLedger.sourceType, filter.sourceType));
  }
  if (filter.dateFrom && filter.dateTo) {
    const { startUtc, endUtc } = witaDateRangeToUtc(filter.dateFrom, filter.dateTo);
    conditions.push(gte(stockLedger.occurredAt, startUtc));
    conditions.push(lte(stockLedger.occurredAt, endUtc));
  } else if (filter.dateFrom) {
    const { startUtc } = witaDateRangeToUtc(filter.dateFrom, filter.dateFrom);
    conditions.push(gte(stockLedger.occurredAt, startUtc));
  } else if (filter.dateTo) {
    const { endUtc } = witaDateRangeToUtc(filter.dateTo, filter.dateTo);
    conditions.push(lte(stockLedger.occurredAt, endUtc));
  }

  const limit = Math.min(Math.max(filter.limit ?? 200, 1), 500);

  return db
    .select({
      id: stockLedger.id,
      partnerId: stockLedger.partnerId,
      partnerName: partners.name,
      productId: stockLedger.productId,
      productName: products.name,
      productSku: products.sku,
      productUnit: products.unit,
      sourceType: stockLedger.sourceType,
      sourceId: stockLedger.sourceId,
      locationFrom: stockLedger.locationFrom,
      locationTo: stockLedger.locationTo,
      quantity: stockLedger.quantity,
      occurredAt: stockLedger.occurredAt,
      createdBy: stockLedger.createdBy,
      createdByName: users.name,
      notes: stockLedger.notes,
    })
    .from(stockLedger)
    .leftJoin(partners, eq(stockLedger.partnerId, partners.id))
    .innerJoin(products, eq(stockLedger.productId, products.id))
    .innerJoin(users, eq(stockLedger.createdBy, users.id))
    .where(and(...conditions))
    .orderBy(desc(stockLedger.occurredAt), desc(stockLedger.createdAt))
    .limit(limit)
    .all();
}

export async function createStockAdjustment(
  db: AppDatabase,
  workspaceId: string,
  userId: string,
  input: CreateStockAdjustmentInput
): Promise<StockLedgerEntryView> {
  const now = nowUtcIso();
  const adjustmentId = randomUUID();
  let ledgerId = '';

  await runWriteTransaction(db, async (tx) => {
    const product = await tx
      .select()
      .from(products)
      .where(and(eq(products.id, input.productId), eq(products.workspaceId, workspaceId)))
      .get();
    if (!product) {
      throw new NotFoundError('Produk tidak ditemukan.');
    }
    if (!product.isActive) {
      throw new ValidationError('Produk sedang nonaktif dan tidak dapat disesuaikan stoknya.');
    }

    const effectivePartnerId = input.location === 'PARTNER' ? (input.partnerId ?? null) : null;
    let balanceBefore: number | null = null;
    let balanceAfter: number | null = null;

    if (input.location === 'PARTNER') {
      if (!effectivePartnerId) {
        throw new ValidationError('Pilih toko mitra untuk penyesuaian stok di lokasi mitra.');
      }
      const partner = await tx
        .select()
        .from(partners)
        .where(and(eq(partners.id, effectivePartnerId), eq(partners.workspaceId, workspaceId)))
        .get();
      if (!partner) {
        throw new NotFoundError('Toko mitra tidak ditemukan.');
      }
      if (!partner.isActive) {
        throw new ValidationError(
          'Toko mitra sedang nonaktif. Aktifkan kembali sebelum menyesuaikan stok.'
        );
      }

      balanceBefore = await getPartnerProductStock(
        tx,
        workspaceId,
        effectivePartnerId,
        input.productId
      );
      if (input.direction === 'DECREASE' && balanceBefore < input.quantity) {
        throw new ConflictError(
          `Stok "${product.name}" di toko mitra hanya ${balanceBefore} ${product.unit}, tidak cukup untuk dikurangi ${input.quantity}.`
        );
      }
      balanceAfter =
        input.direction === 'INCREASE'
          ? balanceBefore + input.quantity
          : balanceBefore - input.quantity;
    }

    const locationFrom: StockLocation | null =
      input.direction === 'DECREASE' ? input.location : null;
    const locationTo: StockLocation | null =
      input.direction === 'INCREASE' ? input.location : null;

    const noteText = input.notes ? `${input.reason} — ${input.notes}` : input.reason;

    ledgerId = await appendStockMovement(tx, {
      workspaceId,
      partnerId: effectivePartnerId,
      productId: input.productId,
      sourceType: 'ADJUSTMENT',
      sourceId: adjustmentId,
      locationFrom,
      locationTo,
      quantity: input.quantity,
      occurredAt: now,
      createdBy: userId,
      notes: noteText,
    });

    await recordAudit(tx, {
      workspaceId,
      userId,
      action: 'STOCK_ADJUSTMENT_RECORDED',
      entityType: 'stock_ledger',
      entityId: ledgerId,
      beforeData:
        balanceBefore !== null
          ? { location: input.location, partnerId: effectivePartnerId, quantity: balanceBefore }
          : null,
      afterData: {
        location: input.location,
        direction: input.direction,
        partnerId: effectivePartnerId,
        productId: input.productId,
        delta: input.quantity,
        quantity: balanceAfter,
      },
      reason: input.reason,
    });
  });

  const created = await db
    .select({
      id: stockLedger.id,
      partnerId: stockLedger.partnerId,
      partnerName: partners.name,
      productId: stockLedger.productId,
      productName: products.name,
      productSku: products.sku,
      productUnit: products.unit,
      sourceType: stockLedger.sourceType,
      sourceId: stockLedger.sourceId,
      locationFrom: stockLedger.locationFrom,
      locationTo: stockLedger.locationTo,
      quantity: stockLedger.quantity,
      occurredAt: stockLedger.occurredAt,
      createdBy: stockLedger.createdBy,
      createdByName: users.name,
      notes: stockLedger.notes,
    })
    .from(stockLedger)
    .leftJoin(partners, eq(stockLedger.partnerId, partners.id))
    .innerJoin(products, eq(stockLedger.productId, products.id))
    .innerJoin(users, eq(stockLedger.createdBy, users.id))
    .where(eq(stockLedger.id, ledgerId))
    .get();

  if (!created) {
    throw new NotFoundError('Entri penyesuaian stok tidak ditemukan.');
  }
  return created;
}
