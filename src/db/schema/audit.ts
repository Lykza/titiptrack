import { sqliteTable, text, index } from 'drizzle-orm/sqlite-core';
import { users, workspaces } from './users.ts';

export const auditLogs = sqliteTable(
  'audit_logs',
  {
    id: text('id').primaryKey(),
    workspaceId: text('workspace_id')
      .notNull()
      .default('default-workspace')
      .references(() => workspaces.id, { onDelete: 'cascade' }),
    userId: text('user_id').references(() => users.id, { onDelete: 'restrict' }),
    action: text('action').notNull(),
    entityType: text('entity_type').notNull(),
    entityId: text('entity_id').notNull(),
    beforeData: text('before_data'),
    afterData: text('after_data'),
    reason: text('reason'),
    createdAt: text('created_at').notNull(),
  },
  (table) => [
    index('audit_logs_ws_created_idx').on(table.workspaceId, table.createdAt),
    index('audit_logs_entity_idx').on(table.entityType, table.entityId, table.createdAt),
    index('audit_logs_user_idx').on(table.userId, table.createdAt),
  ]
);

export type AuditLogRecord = typeof auditLogs.$inferSelect;
