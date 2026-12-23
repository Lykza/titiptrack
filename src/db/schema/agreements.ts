import { sql } from 'drizzle-orm';
import { check, index, integer, sqliteTable, text, uniqueIndex } from 'drizzle-orm/sqlite-core';
import { partners } from './partners.ts';
import { products } from './products.ts';
import { workspaces } from './users.ts';

export const partnerAgreements = sqliteTable(
  'partner_agreements',
  {
    id: text('id').primaryKey(),
    workspaceId: text('workspace_id')
      .notNull()
      .default('default-workspace')
      .references(() => workspaces.id, { onDelete: 'cascade' }),
    partnerId: text('partner_id')
      .notNull()
      .references(() => partners.id, { onDelete: 'restrict' }),
    versionNumber: integer('version_number').notNull(),
    effectiveFrom: text('effective_from').notNull(),
    effectiveUntil: text('effective_until'),
    paymentMode: text('payment_mode', { enum: ['PER_RECONCILIATION', 'COMBINED'] }).notNull(),
    returnTerms: text('return_terms').notNull().default(''),
    damageResponsibility: text('damage_responsibility', {
      enum: ['PARTNER', 'PRODUCER'],
    }).notNull(),
    lossResponsibility: text('loss_responsibility', {
      enum: ['PARTNER', 'PRODUCER'],
    }).notNull(),
    damageChargeValue: integer('damage_charge_value'),
    lossChargeValue: integer('loss_charge_value'),
    notes: text('notes').notNull().default(''),
    status: text('status', { enum: ['ACTIVE', 'SUPERSEDED', 'INACTIVE'] })
      .notNull()
      .default('ACTIVE'),
    createdAt: text('created_at').notNull(),
    updatedAt: text('updated_at').notNull(),
  },
  (table) => [
    uniqueIndex('partner_agreements_one_active_idx')
      .on(table.partnerId)
      .where(sql`${table.status} = 'ACTIVE'`),
    uniqueIndex('partner_agreements_partner_version_idx').on(
      table.partnerId,
      table.versionNumber
    ),
    index('partner_agreements_ws_partner_idx').on(
      table.workspaceId,
      table.partnerId,
      table.createdAt
    ),
    check('partner_agreements_version_positive_chk', sql`${table.versionNumber} >= 1`),
    check(
      'partner_agreements_damage_charge_chk',
      sql`${table.damageChargeValue} IS NULL OR ${table.damageChargeValue} >= 0`
    ),
    check(
      'partner_agreements_loss_charge_chk',
      sql`${table.lossChargeValue} IS NULL OR ${table.lossChargeValue} >= 0`
    ),
  ]
);

export const partnerProducts = sqliteTable(
  'partner_products',
  {
    id: text('id').primaryKey(),
    workspaceId: text('workspace_id')
      .notNull()
      .default('default-workspace')
      .references(() => workspaces.id, { onDelete: 'cascade' }),
    partnerId: text('partner_id')
      .notNull()
      .references(() => partners.id, { onDelete: 'restrict' }),
    productId: text('product_id')
      .notNull()
      .references(() => products.id, { onDelete: 'restrict' }),
    sellingPrice: integer('selling_price'),
    commissionBps: integer('commission_bps'),
    damageChargeValue: integer('damage_charge_value'),
    lossChargeValue: integer('loss_charge_value'),
    effectiveFrom: text('effective_from').notNull(),
    effectiveUntil: text('effective_until'),
    isActive: integer('is_active', { mode: 'boolean' }).notNull().default(true),
    createdAt: text('created_at').notNull(),
    updatedAt: text('updated_at').notNull(),
  },
  (table) => [
    uniqueIndex('partner_products_one_active_idx')
      .on(table.partnerId, table.productId)
      .where(sql`${table.isActive} = 1`),
    index('partner_products_ws_lookup_idx').on(
      table.workspaceId,
      table.partnerId,
      table.productId,
      table.isActive
    ),
    check(
      'partner_products_selling_price_chk',
      sql`${table.sellingPrice} IS NULL OR ${table.sellingPrice} >= 0`
    ),
    check(
      'partner_products_commission_bps_chk',
      sql`${table.commissionBps} IS NULL OR (${table.commissionBps} >= 0 AND ${table.commissionBps} <= 10000)`
    ),
    check(
      'partner_products_damage_charge_chk',
      sql`${table.damageChargeValue} IS NULL OR ${table.damageChargeValue} >= 0`
    ),
    check(
      'partner_products_loss_charge_chk',
      sql`${table.lossChargeValue} IS NULL OR ${table.lossChargeValue} >= 0`
    ),
  ]
);

export type PartnerAgreementRecord = typeof partnerAgreements.$inferSelect;
export type PartnerProductRecord = typeof partnerProducts.$inferSelect;
