ALTER TABLE `partners` ADD `portal_token` text;--> statement-breakpoint
ALTER TABLE `partners` ADD `portal_token_updated_at` text;--> statement-breakpoint
CREATE UNIQUE INDEX `partners_portal_token_unique_idx` ON `partners` (`portal_token`);