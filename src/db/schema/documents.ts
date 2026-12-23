import { sql } from 'drizzle-orm';
import { check, index, integer, sqliteTable, text, uniqueIndex } from 'drizzle-orm/sqlite-core';
import { users, workspaces } from './users.ts';

export const documents = sqliteTable(
  'documents',
  {
    id: text('id').primaryKey(),
    workspaceId: text('workspace_id')
      .notNull()
      .default('default-workspace')
      .references(() => workspaces.id, { onDelete: 'cascade' }),
    documentType: text('document_type', {
      enum: ['INVOICE_PDF', 'RECONCILIATION_PDF'],
    }).notNull(),
    entityType: text('entity_type', {
      enum: ['invoices', 'reconciliations'],
    }).notNull(),
    entityId: text('entity_id').notNull(),
    fileName: text('file_name').notNull(),
    filePath: text('file_path').notNull(),
    version: integer('version').notNull(),
    checksum: text('checksum').notNull(),
    byteSize: integer('byte_size').notNull(),
    generatedAt: text('generated_at').notNull(),
    generatedBy: text('generated_by')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
  },
  (table) => [
    uniqueIndex('documents_entity_version_idx').on(
      table.entityType,
      table.entityId,
      table.version
    ),
    index('documents_ws_entity_idx').on(
      table.workspaceId,
      table.entityType,
      table.entityId,
      table.generatedAt
    ),
    check('documents_version_positive_chk', sql`${table.version} >= 1`),
    check('documents_byte_size_positive_chk', sql`${table.byteSize} > 0`),
  ]
);

export type DocumentRecord = typeof documents.$inferSelect;
