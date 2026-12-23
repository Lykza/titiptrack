import { sql } from 'drizzle-orm';
import { check, index, integer, sqliteTable, text, uniqueIndex } from 'drizzle-orm/sqlite-core';
import { partners } from './partners.ts';
import { products } from './products.ts';
import { users, workspaces } from './users.ts';

export const consignments = sqliteTable(
  'consignments',
  {
    id: text('id').primaryKey(),
    workspaceId: text('workspace_id')
      .notNull()
      .default('default-workspace')
      .references(() => workspaces.id, { onDelete: 'cascade' }),
    partnerId: text('partner_id')
      .notNull()
      .references(() => partners.id, { onDelete: 'restrict' }),
    referenceNumber: text('reference_number'),
    consignmentDate: text('consignment_date').notNull(),
    status: text('status', { enum: ['DRAFT', 'CONFIRMED', 'CANCELLED', 'REVERSED'] })
      .notNull()
      .default('DRAFT'),
    notes: text('notes').notNull().default(''),
    reversalReason: text('reversal_reason'),
    confirmedAt: text('confirmed_at'),
    reversedAt: text('reversed_at'),
    createdBy: text('created_by')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    createdAt: text('created_at').notNull(),
    updatedAt: text('updated_at').notNull(),
  },
  (table) => [
    uniqueIndex('consignments_ws_ref_unique_idx')
      .on(table.workspaceId, table.referenceNumber)
      .where(sql`${table.referenceNumber} IS NOT NULL`),
    index('consignments_ws_partner_date_idx').on(
      table.workspaceId,
      table.partnerId,
      table.consignmentDate
    ),
    index('consignments_status_idx').on(table.status, table.createdAt),
  ]
);

export const consignmentItems = sqliteTable(
  'consignment_items',
  {
    id: text('id').primaryKey(),
    consignmentId: text('consignment_id')
      .notNull()
      .references(() => consignments.id, { onDelete: 'cascade' }),
    productId: text('product_id')
      .notNull()
      .references(() => products.id, { onDelete: 'restrict' }),
    quantity: integer('quantity').notNull(),
    sellingPriceSnapshot: integer('selling_price_snapshot').notNull(),
    commissionBpsSnapshot: integer('commission_bps_snapshot').notNull(),
    agreementSnapshot: text('agreement_snapshot').notNull(),
    lineNotes: text('line_notes').notNull().default(''),
  },
  (table) => [
    uniqueIndex('consignment_items_consignment_product_idx').on(
      table.consignmentId,
      table.productId
    ),
    index('consignment_items_product_idx').on(table.productId),
    check('consignment_items_quantity_positive_chk', sql`${table.quantity} > 0`),
    check('consignment_items_selling_price_chk', sql`${table.sellingPriceSnapshot} >= 0`),
    check(
      'consignment_items_commission_bps_chk',
      sql`${table.commissionBpsSnapshot} >= 0 AND ${table.commissionBpsSnapshot} <= 10000`
    ),
  ]
);

export type ConsignmentRecord = typeof consignments.$inferSelect;
export type ConsignmentItemRecord = typeof consignmentItems.$inferSelect;
