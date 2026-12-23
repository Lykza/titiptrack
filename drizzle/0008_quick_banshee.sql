ALTER TABLE `workspaces` ADD `plan` text DEFAULT 'FREE' NOT NULL;--> statement-breakpoint
ALTER TABLE `workspaces` ADD `plan_updated_at` text;