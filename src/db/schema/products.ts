import { sql } from 'drizzle-orm';
import { check, index, integer, sqliteTable, text, uniqueIndex } from 'drizzle-orm/sqlite-core';
import { workspaces } from './users.ts';

export const products = sqliteTable(
  'products',
  {
    id: text('id').primaryKey(),
    workspaceId: text('workspace_id')
      .notNull()
      .default('default-workspace')
      .references(() => workspaces.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    sku: text('sku'),
    defaultSellingPrice: integer('default_selling_price').notNull(),
    defaultCommissionBps: integer('default_commission_bps').notNull(),
    defaultDamageCharge: integer('default_damage_charge'),
    defaultLossCharge: integer('default_loss_charge'),
    unit: text('unit').notNull().default('pcs'),
    isActive: integer('is_active', { mode: 'boolean' }).notNull().default(true),
    createdAt: text('created_at').notNull(),
    updatedAt: text('updated_at').notNull(),
  },
  (table) => [
    uniqueIndex('products_ws_sku_unique_idx')
      .on(table.workspaceId, table.sku)
      .where(sql`${table.sku} IS NOT NULL`),
    index('products_ws_name_idx').on(table.workspaceId, table.name),
    index('products_active_idx').on(table.isActive),
    check('products_price_non_negative_chk', sql`${table.defaultSellingPrice} >= 0`),
    check(
      'products_commission_bps_range_chk',
      sql`${table.defaultCommissionBps} >= 0 AND ${table.defaultCommissionBps} <= 10000`
    ),
    check(
      'products_damage_charge_chk',
      sql`${table.defaultDamageCharge} IS NULL OR ${table.defaultDamageCharge} >= 0`
    ),
    check(
      'products_loss_charge_chk',
      sql`${table.defaultLossCharge} IS NULL OR ${table.defaultLossCharge} >= 0`
    ),
  ]
);

export type ProductRecord = typeof products.$inferSelect;
