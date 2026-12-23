import { sql } from 'drizzle-orm';
import { check, index, integer, sqliteTable, text, uniqueIndex } from 'drizzle-orm/sqlite-core';
import { partners } from './partners.ts';
import { products } from './products.ts';
import { users, workspaces } from './users.ts';

export const reconciliations = sqliteTable(
  'reconciliations',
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
    periodStart: text('period_start').notNull(),
    periodEnd: text('period_end').notNull(),
    status: text('status', { enum: ['DRAFT', 'FINAL', 'CANCELLED', 'REVERSED'] })
      .notNull()
      .default('DRAFT'),
    notes: text('notes').notNull().default(''),
    reversalReason: text('reversal_reason'),
    finalizedAt: text('finalized_at'),
    reversedAt: text('reversed_at'),
    createdBy: text('created_by')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    createdAt: text('created_at').notNull(),
    updatedAt: text('updated_at').notNull(),
  },
  (table) => [
    uniqueIndex('reconciliations_ws_ref_unique_idx')
      .on(table.workspaceId, table.referenceNumber)
      .where(sql`${table.referenceNumber} IS NOT NULL`),
    index('reconciliations_ws_partner_period_idx').on(
      table.workspaceId,
      table.partnerId,
      table.periodStart,
      table.periodEnd
    ),
    index('reconciliations_status_idx').on(table.status, table.createdAt),
  ]
);

export const reconciliationItems = sqliteTable(
  'reconciliation_items',
  {
    id: text('id').primaryKey(),
    reconciliationId: text('reconciliation_id')
      .notNull()
      .references(() => reconciliations.id, { onDelete: 'cascade' }),
    productId: text('product_id')
      .notNull()
      .references(() => products.id, { onDelete: 'restrict' }),
    availableQuantity: integer('available_quantity').notNull(),
    physicalRemaining: integer('physical_remaining').notNull(),
    returnedQuantity: integer('returned_quantity').notNull().default(0),
    damagedQuantity: integer('damaged_quantity').notNull().default(0),
    lostQuantity: integer('lost_quantity').notNull().default(0),
    soldQuantity: integer('sold_quantity').notNull(),
    sellingPriceSnapshot: integer('selling_price_snapshot').notNull(),
    commissionBpsSnapshot: integer('commission_bps_snapshot').notNull(),
    grossSales: integer('gross_sales').notNull(),
    commissionAmount: integer('commission_amount').notNull(),
    netSales: integer('net_sales').notNull(),
    damageResponsibility: text('damage_responsibility', {
      enum: ['PARTNER', 'PRODUCER'],
    }).notNull(),
    lossResponsibility: text('loss_responsibility', {
      enum: ['PARTNER', 'PRODUCER'],
    }).notNull(),
    damageChargeSnapshot: integer('damage_charge_snapshot').notNull().default(0),
    lossChargeSnapshot: integer('loss_charge_snapshot').notNull().default(0),
    damageChargeTotal: integer('damage_charge_total').notNull().default(0),
    lossChargeTotal: integer('loss_charge_total').notNull().default(0),
    returnCondition: text('return_condition').notNull().default('Baik / Layak Jual'),
    lineNotes: text('line_notes').notNull().default(''),
  },
  (table) => [
    uniqueIndex('reconciliation_items_rec_product_idx').on(
      table.reconciliationId,
      table.productId
    ),
    index('reconciliation_items_product_idx').on(table.productId),
    check('reconciliation_items_available_chk', sql`${table.availableQuantity} >= 0`),
    check('reconciliation_items_physical_chk', sql`${table.physicalRemaining} >= 0`),
    check('reconciliation_items_returned_chk', sql`${table.returnedQuantity} >= 0`),
    check('reconciliation_items_damaged_chk', sql`${table.damagedQuantity} >= 0`),
    check('reconciliation_items_lost_chk', sql`${table.lostQuantity} >= 0`),
    check('reconciliation_items_sold_chk', sql`${table.soldQuantity} >= 0`),
    check('reconciliation_items_price_chk', sql`${table.sellingPriceSnapshot} >= 0`),
    check(
      'reconciliation_items_commission_chk',
      sql`${table.commissionBpsSnapshot} >= 0 AND ${table.commissionBpsSnapshot} <= 10000`
    ),
    check('reconciliation_items_damage_charge_chk', sql`${table.damageChargeSnapshot} >= 0`),
    check('reconciliation_items_loss_charge_chk', sql`${table.lossChargeSnapshot} >= 0`),
  ]
);

export const returnRecords = sqliteTable(
  'return_records',
  {
    id: text('id').primaryKey(),
    workspaceId: text('workspace_id')
      .notNull()
      .default('default-workspace')
      .references(() => workspaces.id, { onDelete: 'cascade' }),
    partnerId: text('partner_id')
      .notNull()
      .references(() => partners.id, { onDelete: 'restrict' }),
    reconciliationItemId: text('reconciliation_item_id').references(
      () => reconciliationItems.id,
      { onDelete: 'restrict' }
    ),
    productId: text('product_id')
      .notNull()
      .references(() => products.id, { onDelete: 'restrict' }),
    quantity: integer('quantity').notNull(),
    condition: text('condition').notNull(),
    status: text('status', { enum: ['IN_TRANSIT', 'RECEIVED', 'CANCELLED'] })
      .notNull()
      .default('IN_TRANSIT'),
    reportedAt: text('reported_at').notNull(),
    receivedAt: text('received_at'),
    receivedBy: text('received_by').references(() => users.id, { onDelete: 'restrict' }),
    notes: text('notes').notNull().default(''),
    createdBy: text('created_by')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    createdAt: text('created_at').notNull(),
    updatedAt: text('updated_at').notNull(),
  },
  (table) => [
    index('return_records_ws_partner_status_idx').on(
      table.workspaceId,
      table.partnerId,
      table.status
    ),
    index('return_records_rec_item_idx').on(table.reconciliationItemId),
    check('return_records_quantity_positive_chk', sql`${table.quantity} > 0`),
  ]
);

export type ReconciliationRecord = typeof reconciliations.$inferSelect;
export type ReconciliationItemRecord = typeof reconciliationItems.$inferSelect;
export type ReturnRecord = typeof returnRecords.$inferSelect;
