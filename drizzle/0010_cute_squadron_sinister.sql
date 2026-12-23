CREATE TABLE `partner_account_links` (
	`id` text PRIMARY KEY NOT NULL,
	`partner_account_id` text NOT NULL,
	`partner_id` text NOT NULL,
	`created_at` text NOT NULL,
	FOREIGN KEY (`partner_account_id`) REFERENCES `partner_accounts`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`partner_id`) REFERENCES `partners`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `partner_account_links_unique_idx` ON `partner_account_links` (`partner_account_id`,`partner_id`);--> statement-breakpoint
CREATE INDEX `partner_account_links_partner_idx` ON `partner_account_links` (`partner_id`);--> statement-breakpoint
CREATE TABLE `partner_account_sessions` (
	`id` text PRIMARY KEY NOT NULL,
	`partner_account_id` text NOT NULL,
	`token_hash` text NOT NULL,
	`expires_at` text NOT NULL,
	`created_at` text NOT NULL,
	FOREIGN KEY (`partner_account_id`) REFERENCES `partner_accounts`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `partner_account_sessions_token_hash_unique_idx` ON `partner_account_sessions` (`token_hash`);--> statement-breakpoint
CREATE INDEX `partner_account_sessions_account_idx` ON `partner_account_sessions` (`partner_account_id`);--> statement-breakpoint
CREATE TABLE `partner_accounts` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`email` text NOT NULL,
	`password_hash` text NOT NULL,
	`whatsapp_number` text DEFAULT '' NOT NULL,
	`status` text DEFAULT 'ACTIVE' NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `partner_accounts_email_unique_idx` ON `partner_accounts` (`email`);--> statement-breakpoint
ALTER TABLE `partners` ADD `portal_code` text;--> statement-breakpoint
CREATE UNIQUE INDEX `partners_portal_code_unique_idx` ON `partners` (`portal_code`);