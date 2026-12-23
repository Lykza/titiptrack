import { randomUUID } from 'node:crypto';
import { and, asc, eq, sql } from 'drizzle-orm';
import type { AppDatabase, AppTransaction } from '@/db';
import {
  stockLedger,
  type StockLedgerRecord,
  type StockLedgerSourceType,
  type StockLocation,
} from '@/db/schema';
import { nowUtcIso } from '@/lib/date';
import { ValidationError } from '@/lib/errors';

export interface AppendStockMovementInput {
  workspaceId: string;
  partnerId: string | null;
  productId: string;
  sourceType: StockLedgerSourceType;
  sourceId: string;
  locationFrom: StockLocation | null;
  locationTo: StockLocation | null;
  quantity: number;
  occurredAt?: string;
  createdBy: string;
  notes?: string;
}

/**
 * Append-only writer for `stock_ledger`. Always execute inside the caller's
 * business transaction so stock movements commit atomically with the source document.
 */
export async function appendStockMovement(
  dbOrTx: AppDatabase | AppTransaction,
  input: AppendStockMovementInput
): Promise<string> {
  if (!Number.isSafeInteger(input.quantity) || input.quantity <= 0) {
    throw new ValidationError('Kuantitas pergerakan stok harus berupa bilangan bulat positif.');
  }
  if (!input.locationFrom && !input.locationTo) {
    throw new ValidationError('Pergerakan stok harus memiliki lokasi asal atau tujuan.');
  }
  if (input.locationFrom && input.locationFrom === input.locationTo) {
    throw new ValidationError('Lokasi asal dan tujuan pergerakan stok tidak boleh sama.');
  }

  const now = nowUtcIso();
  const id = randomUUID();

  await dbOrTx
    .insert(stockLedger)
    .values({
      id,
      workspaceId: input.workspaceId,
      partnerId: input.partnerId,
      productId: input.productId,
      sourceType: input.sourceType,
      sourceId: input.sourceId,
      locationFrom: input.locationFrom,
      locationTo: input.locationTo,
      quantity: input.quantity,
      occurredAt: input.occurredAt ?? now,
      createdBy: input.createdBy,
      notes: input.notes ?? '',
      createdAt: now,
    })
    .run();

  return id;
}

/**
 * Compute net available quantity of a product currently held at a partner location
 * from the append-only `stock_ledger`.
 */
export async function getPartnerProductStock(
  dbOrTx: AppDatabase | AppTransaction,
  workspaceId: string,
  partnerId: string,
  productId: string
): Promise<number> {
  const row = await dbOrTx
    .select({
      netQty: sql<number>`COALESCE(SUM(CASE WHEN ${stockLedger.locationTo} = 'PARTNER' THEN ${stockLedger.quantity} WHEN ${stockLedger.locationFrom} = 'PARTNER' THEN -${stockLedger.quantity} ELSE 0 END), 0)`,
    })
    .from(stockLedger)
    .where(
      and(
        eq(stockLedger.workspaceId, workspaceId),
        eq(stockLedger.partnerId, partnerId),
        eq(stockLedger.productId, productId)
      )
    )
    .get();

  return Number(row?.netQty ?? 0);
}

/** List immutable ledger movements associated with a specific source document. */
export async function listLedgerBySource(
  dbOrTx: AppDatabase | AppTransaction,
  workspaceId: string,
  sourceId: string
): Promise<StockLedgerRecord[]> {
  return dbOrTx
    .select()
    .from(stockLedger)
    .where(and(eq(stockLedger.workspaceId, workspaceId), eq(stockLedger.sourceId, sourceId)))
    .orderBy(asc(stockLedger.occurredAt), asc(stockLedger.createdAt))
    .all();
}
