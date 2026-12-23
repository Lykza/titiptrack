import { index, integer, sqliteTable, text, uniqueIndex } from 'drizzle-orm/sqlite-core';
import { workspaces } from './users.ts';

export const partners = sqliteTable(
  'partners',
  {
    id: text('id').primaryKey(),
    workspaceId: text('workspace_id')
      .notNull()
      .default('default-workspace')
      .references(() => workspaces.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    address: text('address').notNull().default(''),
    whatsappNumber: text('whatsapp_number').notNull(),
    notes: text('notes').notNull().default(''),
    portalToken: text('portal_token'),
    portalCode: text('portal_code'),
    portalTokenUpdatedAt: text('portal_token_updated_at'),
    isActive: integer('is_active', { mode: 'boolean' }).notNull().default(true),
    createdAt: text('created_at').notNull(),
    updatedAt: text('updated_at').notNull(),
  },
  (table) => [
    index('partners_ws_name_idx').on(table.workspaceId, table.name),
    index('partners_active_idx').on(table.isActive),
    uniqueIndex('partners_portal_token_unique_idx').on(table.portalToken),
    uniqueIndex('partners_portal_code_unique_idx').on(table.portalCode),
  ]
);

export type PartnerRecord = typeof partners.$inferSelect;
