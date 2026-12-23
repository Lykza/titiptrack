import { index, sqliteTable, text, uniqueIndex } from 'drizzle-orm/sqlite-core';
import { partners } from './partners.ts';

export const partnerAccounts = sqliteTable(
  'partner_accounts',
  {
    id: text('id').primaryKey(),
    name: text('name').notNull(),
    email: text('email').notNull(),
    passwordHash: text('password_hash').notNull(),
    whatsappNumber: text('whatsapp_number').notNull().default(''),
    status: text('status', { enum: ['ACTIVE', 'INACTIVE'] }).notNull().default('ACTIVE'),
    createdAt: text('created_at').notNull(),
    updatedAt: text('updated_at').notNull(),
  },
  (table) => [uniqueIndex('partner_accounts_email_unique_idx').on(table.email)]
);

export const partnerAccountSessions = sqliteTable(
  'partner_account_sessions',
  {
    id: text('id').primaryKey(),
    partnerAccountId: text('partner_account_id')
      .notNull()
      .references(() => partnerAccounts.id, { onDelete: 'cascade' }),
    tokenHash: text('token_hash').notNull(),
    expiresAt: text('expires_at').notNull(),
    createdAt: text('created_at').notNull(),
  },
  (table) => [
    uniqueIndex('partner_account_sessions_token_hash_unique_idx').on(table.tokenHash),
    index('partner_account_sessions_account_idx').on(table.partnerAccountId),
  ]
);

export const partnerAccountLinks = sqliteTable(
  'partner_account_links',
  {
    id: text('id').primaryKey(),
    partnerAccountId: text('partner_account_id')
      .notNull()
      .references(() => partnerAccounts.id, { onDelete: 'cascade' }),
    partnerId: text('partner_id')
      .notNull()
      .references(() => partners.id, { onDelete: 'cascade' }),
    createdAt: text('created_at').notNull(),
  },
  (table) => [
    uniqueIndex('partner_account_links_unique_idx').on(table.partnerAccountId, table.partnerId),
    index('partner_account_links_partner_idx').on(table.partnerId),
  ]
);

export type PartnerAccountRecord = typeof partnerAccounts.$inferSelect;
export type PartnerAccountSessionRecord = typeof partnerAccountSessions.$inferSelect;
export type PartnerAccountLinkRecord = typeof partnerAccountLinks.$inferSelect;
