import { sqliteTable, text, uniqueIndex } from 'drizzle-orm/sqlite-core';
import { workspaces } from './users.ts';

export const businessProfiles = sqliteTable(
  'business_profiles',
  {
    id: text('id').primaryKey(),
    workspaceId: text('workspace_id')
      .notNull()
      .default('default-workspace')
      .references(() => workspaces.id, { onDelete: 'cascade' }),
    businessName: text('business_name').notNull(),
    address: text('address').notNull().default(''),
    phone: text('phone').notNull().default(''),
    logoPath: text('logo_path'),
    timezone: text('timezone').notNull().default('Asia/Makassar'),
    documentSettings: text('document_settings').notNull().default('{}'),
    createdAt: text('created_at').notNull(),
    updatedAt: text('updated_at').notNull(),
  },
  (table) => [uniqueIndex('business_profiles_ws_unique_idx').on(table.workspaceId)]
);

export type BusinessProfileRecord = typeof businessProfiles.$inferSelect;
