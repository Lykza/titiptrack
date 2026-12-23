import { sql } from 'drizzle-orm';
import { check, index, integer, sqliteTable, text } from 'drizzle-orm/sqlite-core';
import { partners } from './partners.ts';
import { products } from './products.ts';
import { users, workspaces } from './users.ts';

export type StockLocation = 'PRODUCER' | 'PARTNER' | 'RETURN_TRANSIT';

export type StockLedgerSourceType =
  | 'CONSIGNMENT'
  | 'CONSIGNMENT_REVERSAL'
  | 'RECONCILIATION_SALE'
  | 'RECONCILIATION_DAMAGED'
  | 'RECONCILIATION_LOST'
  | 'RECONCILIATION_REVERSAL'
  | 'RETURN_TRANSIT_IN'
  | 'RETURN_RECEIVED'
  | 'ADJUSTMENT';

export const stockLedger = sqliteTable(
  'stock_ledger',
  {
    id: text('id').primaryKey(),
    workspaceId: text('workspace_id')
      .notNull()
      .default('default-workspace')
      .references(() => workspaces.id, { onDelete: 'cascade' }),
    partnerId: text('partner_id').references(() => partners.id, { onDelete: 'restrict' }),
    productId: text('product_id')
      .notNull()
      .references(() => products.id, { onDelete: 'restrict' }),
    sourceType: text('source_type').$type<StockLedgerSourceType>().notNull(),
    sourceId: text('source_id').notNull(),
    locationFrom: text('location_from').$type<StockLocation | null>(),
    locationTo: text('location_to').$type<StockLocation | null>(),
    quantity: integer('quantity').notNull(),
    occurredAt: text('occurred_at').notNull(),
    createdBy: text('created_by')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    notes: text('notes').notNull().default(''),
    createdAt: text('created_at').notNull(),
  },
  (table) => [
    check('stock_ledger_quantity_positive_chk', sql`${table.quantity} > 0`),
    check(
      'stock_ledger_has_location_chk',
      sql`${table.locationFrom} IS NOT NULL OR ${table.locationTo} IS NOT NULL`
    ),
    index('stock_ledger_ws_occurred_idx').on(table.workspaceId, table.occurredAt),
    index('stock_ledger_partner_product_idx').on(
      table.partnerId,
      table.productId,
      table.occurredAt
    ),
    index('stock_ledger_source_idx').on(table.sourceType, table.sourceId),
    index('stock_ledger_occurred_idx').on(table.occurredAt),
  ]
);

export type StockLedgerRecord = typeof stockLedger.$inferSelect;
