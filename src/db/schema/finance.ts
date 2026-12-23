import { sql } from 'drizzle-orm';
import { check, index, integer, sqliteTable, text, uniqueIndex } from 'drizzle-orm/sqlite-core';
import { partners } from './partners.ts';
import { reconciliationItems, reconciliations } from './reconciliations.ts';
import { users, workspaces } from './users.ts';

export const invoices = sqliteTable(
  'invoices',
  {
    id: text('id').primaryKey(),
    workspaceId: text('workspace_id')
      .notNull()
      .default('default-workspace')
      .references(() => workspaces.id, { onDelete: 'cascade' }),
    partnerId: text('partner_id')
      .notNull()
      .references(() => partners.id, { onDelete: 'restrict' }),
    invoiceNumber: text('invoice_number'),
    billingMode: text('billing_mode', { enum: ['PER_RECONCILIATION', 'COMBINED'] }).notNull(),
    issueDate: text('issue_date').notNull(),
    dueDate: text('due_date'),
    subtotalSales: integer('subtotal_sales').notNull(),
    commissionTotal: integer('commission_total').notNull(),
    additionalCharges: integer('additional_charges').notNull().default(0),
    adjustments: integer('adjustments').notNull().default(0),
    totalAmount: integer('total_amount').notNull(),
    status: text('status', {
      enum: ['DRAFT', 'ISSUED', 'PARTIALLY_PAID', 'PAID', 'VOIDED'],
    })
      .notNull()
      .default('DRAFT'),
    notes: text('notes').notNull().default(''),
    voidReason: text('void_reason'),
    issuedAt: text('issued_at'),
    voidedAt: text('voided_at'),
    createdBy: text('created_by')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    createdAt: text('created_at').notNull(),
    updatedAt: text('updated_at').notNull(),
  },
  (table) => [
    uniqueIndex('invoices_ws_num_unique_idx')
      .on(table.workspaceId, table.invoiceNumber)
      .where(sql`${table.invoiceNumber} IS NOT NULL`),
    index('invoices_ws_partner_status_idx').on(table.workspaceId, table.partnerId, table.status),
    index('invoices_issue_date_idx').on(table.issueDate),
    check('invoices_subtotal_sales_chk', sql`${table.subtotalSales} >= 0`),
    check('invoices_commission_total_chk', sql`${table.commissionTotal} >= 0`),
    check('invoices_additional_charges_chk', sql`${table.additionalCharges} >= 0`),
    check('invoices_total_amount_chk', sql`${table.totalAmount} >= 0`),
  ]
);

/**
 * Join table enforcing via partial unique index that a reconciliation can appear
 * on at most one active (non-voided) invoice at any given time.
 */
export const invoiceReconciliations = sqliteTable(
  'invoice_reconciliations',
  {
    id: text('id').primaryKey(),
    invoiceId: text('invoice_id')
      .notNull()
      .references(() => invoices.id, { onDelete: 'cascade' }),
    reconciliationId: text('reconciliation_id')
      .notNull()
      .references(() => reconciliations.id, { onDelete: 'restrict' }),
    isActive: integer('is_active', { mode: 'boolean' }).notNull().default(true),
    createdAt: text('created_at').notNull(),
  },
  (table) => [
    uniqueIndex('invoice_reconciliations_one_active_idx')
      .on(table.reconciliationId)
      .where(sql`${table.isActive} = 1`),
    index('invoice_reconciliations_invoice_idx').on(table.invoiceId),
  ]
);

export const invoiceItems = sqliteTable(
  'invoice_items',
  {
    id: text('id').primaryKey(),
    invoiceId: text('invoice_id')
      .notNull()
      .references(() => invoices.id, { onDelete: 'cascade' }),
    reconciliationItemId: text('reconciliation_item_id').references(
      () => reconciliationItems.id,
      { onDelete: 'restrict' }
    ),
    description: text('description').notNull(),
    quantity: integer('quantity').notNull(),
    unitValue: integer('unit_value').notNull(),
    lineAmount: integer('line_amount').notNull(),
    itemType: text('item_type', {
      enum: ['NET_SALES', 'DAMAGE_CHARGE', 'LOSS_CHARGE', 'ADJUSTMENT'],
    }).notNull(),
  },
  (table) => [
    index('invoice_items_invoice_idx').on(table.invoiceId),
    index('invoice_items_rec_item_idx').on(table.reconciliationItemId),
    check('invoice_items_quantity_chk', sql`${table.quantity} >= 0`),
  ]
);

export const payments = sqliteTable(
  'payments',
  {
    id: text('id').primaryKey(),
    workspaceId: text('workspace_id')
      .notNull()
      .default('default-workspace')
      .references(() => workspaces.id, { onDelete: 'cascade' }),
    partnerId: text('partner_id')
      .notNull()
      .references(() => partners.id, { onDelete: 'restrict' }),
    paymentNumber: text('payment_number').notNull(),
    paymentDate: text('payment_date').notNull(),
    amount: integer('amount').notNull(),
    paymentMethod: text('payment_method', {
      enum: ['TRANSFER', 'CASH', 'QRIS', 'OTHER'],
    }).notNull(),
    reference: text('reference').notNull().default(''),
    notes: text('notes').notNull().default(''),
    status: text('status', { enum: ['RECORDED', 'REVERSED'] })
      .notNull()
      .default('RECORDED'),
    reversalReason: text('reversal_reason'),
    reversedAt: text('reversed_at'),
    createdBy: text('created_by')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    createdAt: text('created_at').notNull(),
    updatedAt: text('updated_at').notNull(),
  },
  (table) => [
    uniqueIndex('payments_ws_num_unique_idx').on(table.workspaceId, table.paymentNumber),
    index('payments_ws_partner_date_idx').on(table.workspaceId, table.partnerId, table.paymentDate),
    index('payments_status_idx').on(table.status),
    check('payments_amount_positive_chk', sql`${table.amount} > 0`),
  ]
);

export const paymentAllocations = sqliteTable(
  'payment_allocations',
  {
    id: text('id').primaryKey(),
    paymentId: text('payment_id')
      .notNull()
      .references(() => payments.id, { onDelete: 'cascade' }),
    invoiceId: text('invoice_id')
      .notNull()
      .references(() => invoices.id, { onDelete: 'restrict' }),
    allocatedAmount: integer('allocated_amount').notNull(),
    createdAt: text('created_at').notNull(),
    updatedAt: text('updated_at').notNull(),
  },
  (table) => [
    uniqueIndex('payment_allocations_payment_invoice_idx').on(table.paymentId, table.invoiceId),
    index('payment_allocations_invoice_idx').on(table.invoiceId),
    check('payment_allocations_positive_chk', sql`${table.allocatedAmount} > 0`),
  ]
);

export type InvoiceRecord = typeof invoices.$inferSelect;
export type InvoiceItemRecord = typeof invoiceItems.$inferSelect;
export type PaymentRecord = typeof payments.$inferSelect;
export type PaymentAllocationRecord = typeof paymentAllocations.$inferSelect;
