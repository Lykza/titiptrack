CREATE TABLE `workspaces` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL
);
--> statement-breakpoint
INSERT OR IGNORE INTO `workspaces` (`id`, `name`, `created_at`, `updated_at`) VALUES ('default-workspace', 'Workspace Utama', '2026-01-01T00:00:00.000Z', '2026-01-01T00:00:00.000Z');
--> statement-breakpoint
DROP INDEX `document_sequences_prefix_ym_unique_idx`;--> statement-breakpoint
ALTER TABLE `document_sequences` ADD `workspace_id` text DEFAULT 'default-workspace' NOT NULL REFERENCES workspaces(id);--> statement-breakpoint
CREATE UNIQUE INDEX `document_sequences_ws_prefix_ym_unique_idx` ON `document_sequences` (`workspace_id`,`prefix`,`year_month`);--> statement-breakpoint
DROP INDEX `products_sku_unique_idx`;--> statement-breakpoint
DROP INDEX `products_name_idx`;--> statement-breakpoint
ALTER TABLE `products` ADD `workspace_id` text DEFAULT 'default-workspace' NOT NULL REFERENCES workspaces(id);--> statement-breakpoint
CREATE UNIQUE INDEX `products_ws_sku_unique_idx` ON `products` (`workspace_id`,`sku`) WHERE "products"."sku" IS NOT NULL;--> statement-breakpoint
CREATE INDEX `products_ws_name_idx` ON `products` (`workspace_id`,`name`);--> statement-breakpoint
DROP INDEX `partners_name_idx`;--> statement-breakpoint
ALTER TABLE `partners` ADD `workspace_id` text DEFAULT 'default-workspace' NOT NULL REFERENCES workspaces(id);--> statement-breakpoint
CREATE INDEX `partners_ws_name_idx` ON `partners` (`workspace_id`,`name`);--> statement-breakpoint
DROP INDEX `partner_agreements_partner_idx`;--> statement-breakpoint
ALTER TABLE `partner_agreements` ADD `workspace_id` text DEFAULT 'default-workspace' NOT NULL REFERENCES workspaces(id);--> statement-breakpoint
CREATE INDEX `partner_agreements_ws_partner_idx` ON `partner_agreements` (`workspace_id`,`partner_id`,`created_at`);--> statement-breakpoint
DROP INDEX `partner_products_lookup_idx`;--> statement-breakpoint
ALTER TABLE `partner_products` ADD `workspace_id` text DEFAULT 'default-workspace' NOT NULL REFERENCES workspaces(id);--> statement-breakpoint
CREATE INDEX `partner_products_ws_lookup_idx` ON `partner_products` (`workspace_id`,`partner_id`,`product_id`,`is_active`);--> statement-breakpoint
DROP INDEX `consignments_reference_unique_idx`;--> statement-breakpoint
DROP INDEX `consignments_partner_date_idx`;--> statement-breakpoint
ALTER TABLE `consignments` ADD `workspace_id` text DEFAULT 'default-workspace' NOT NULL REFERENCES workspaces(id);--> statement-breakpoint
CREATE UNIQUE INDEX `consignments_ws_ref_unique_idx` ON `consignments` (`workspace_id`,`reference_number`) WHERE "consignments"."reference_number" IS NOT NULL;--> statement-breakpoint
CREATE INDEX `consignments_ws_partner_date_idx` ON `consignments` (`workspace_id`,`partner_id`,`consignment_date`);--> statement-breakpoint
DROP INDEX `reconciliations_reference_unique_idx`;--> statement-breakpoint
DROP INDEX `reconciliations_partner_period_idx`;--> statement-breakpoint
ALTER TABLE `reconciliations` ADD `workspace_id` text DEFAULT 'default-workspace' NOT NULL REFERENCES workspaces(id);--> statement-breakpoint
CREATE UNIQUE INDEX `reconciliations_ws_ref_unique_idx` ON `reconciliations` (`workspace_id`,`reference_number`) WHERE "reconciliations"."reference_number" IS NOT NULL;--> statement-breakpoint
CREATE INDEX `reconciliations_ws_partner_period_idx` ON `reconciliations` (`workspace_id`,`partner_id`,`period_start`,`period_end`);--> statement-breakpoint
DROP INDEX `return_records_partner_status_idx`;--> statement-breakpoint
ALTER TABLE `return_records` ADD `workspace_id` text DEFAULT 'default-workspace' NOT NULL REFERENCES workspaces(id);--> statement-breakpoint
CREATE INDEX `return_records_ws_partner_status_idx` ON `return_records` (`workspace_id`,`partner_id`,`status`);--> statement-breakpoint
DROP INDEX `invoices_number_unique_idx`;--> statement-breakpoint
DROP INDEX `invoices_partner_status_idx`;--> statement-breakpoint
ALTER TABLE `invoices` ADD `workspace_id` text DEFAULT 'default-workspace' NOT NULL REFERENCES workspaces(id);--> statement-breakpoint
CREATE UNIQUE INDEX `invoices_ws_num_unique_idx` ON `invoices` (`workspace_id`,`invoice_number`) WHERE "invoices"."invoice_number" IS NOT NULL;--> statement-breakpoint
CREATE INDEX `invoices_ws_partner_status_idx` ON `invoices` (`workspace_id`,`partner_id`,`status`);--> statement-breakpoint
DROP INDEX `payments_number_unique_idx`;--> statement-breakpoint
DROP INDEX `payments_partner_date_idx`;--> statement-breakpoint
ALTER TABLE `payments` ADD `workspace_id` text DEFAULT 'default-workspace' NOT NULL REFERENCES workspaces(id);--> statement-breakpoint
CREATE UNIQUE INDEX `payments_ws_num_unique_idx` ON `payments` (`workspace_id`,`payment_number`);--> statement-breakpoint
CREATE INDEX `payments_ws_partner_date_idx` ON `payments` (`workspace_id`,`partner_id`,`payment_date`);--> statement-breakpoint
DROP INDEX `documents_entity_idx`;--> statement-breakpoint
ALTER TABLE `documents` ADD `workspace_id` text DEFAULT 'default-workspace' NOT NULL REFERENCES workspaces(id);--> statement-breakpoint
CREATE INDEX `documents_ws_entity_idx` ON `documents` (`workspace_id`,`entity_type`,`entity_id`,`generated_at`);--> statement-breakpoint
ALTER TABLE `users` ADD `workspace_id` text DEFAULT 'default-workspace' NOT NULL REFERENCES workspaces(id);--> statement-breakpoint
CREATE INDEX `users_workspace_idx` ON `users` (`workspace_id`);--> statement-breakpoint
ALTER TABLE `audit_logs` ADD `workspace_id` text DEFAULT 'default-workspace' NOT NULL REFERENCES workspaces(id);--> statement-breakpoint
CREATE INDEX `audit_logs_ws_created_idx` ON `audit_logs` (`workspace_id`,`created_at`);--> statement-breakpoint
ALTER TABLE `business_profiles` ADD `workspace_id` text DEFAULT 'default-workspace' NOT NULL REFERENCES workspaces(id);--> statement-breakpoint
CREATE UNIQUE INDEX `business_profiles_ws_unique_idx` ON `business_profiles` (`workspace_id`);--> statement-breakpoint
ALTER TABLE `stock_ledger` ADD `workspace_id` text DEFAULT 'default-workspace' NOT NULL REFERENCES workspaces(id);--> statement-breakpoint
CREATE INDEX `stock_ledger_ws_occurred_idx` ON `stock_ledger` (`workspace_id`,`occurred_at`);