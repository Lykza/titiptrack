import { sqliteTable, text, integer, uniqueIndex, index } from 'drizzle-orm/sqlite-core';

export const workspaces = sqliteTable('workspaces', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  plan: text('plan', { enum: ['FREE', 'PRO'] }).notNull().default('FREE'),
  planUpdatedAt: text('plan_updated_at'),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
});

export const users = sqliteTable(
  'users',
  {
    id: text('id').primaryKey(),
    workspaceId: text('workspace_id')
      .notNull()
      .default('default-workspace')
      .references(() => workspaces.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    email: text('email').notNull(),
    passwordHash: text('password_hash').notNull(),
    role: text('role', { enum: ['ADMIN'] }).notNull().default('ADMIN'),
    status: text('status', { enum: ['ACTIVE', 'INACTIVE'] }).notNull().default('ACTIVE'),
    createdAt: text('created_at').notNull(),
    updatedAt: text('updated_at').notNull(),
  },
  (table) => [
    uniqueIndex('users_email_unique_idx').on(table.email),
    index('users_workspace_idx').on(table.workspaceId),
  ]
);

export const sessions = sqliteTable(
  'sessions',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    tokenHash: text('token_hash').notNull(),
    expiresAt: text('expires_at').notNull(),
    createdAt: text('created_at').notNull(),
  },
  (table) => [
    uniqueIndex('sessions_token_hash_unique_idx').on(table.tokenHash),
    index('sessions_user_id_idx').on(table.userId),
  ]
);

export const documentSequences = sqliteTable(
  'document_sequences',
  {
    id: text('id').primaryKey(),
    workspaceId: text('workspace_id')
      .notNull()
      .default('default-workspace')
      .references(() => workspaces.id, { onDelete: 'cascade' }),
    prefix: text('prefix', { enum: ['TTP', 'REK', 'INV', 'PAY'] }).notNull(),
    yearMonth: text('year_month').notNull(),
    lastValue: integer('last_value').notNull().default(0),
    updatedAt: text('updated_at').notNull(),
  },
  (table) => [
    uniqueIndex('document_sequences_ws_prefix_ym_unique_idx').on(
      table.workspaceId,
      table.prefix,
      table.yearMonth
    ),
  ]
);

export type WorkspaceRecord = typeof workspaces.$inferSelect;
export type UserRecord = typeof users.$inferSelect;
export type SessionRecord = typeof sessions.$inferSelect;
