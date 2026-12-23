CREATE TABLE `reconciliation_items` (
	`id` text PRIMARY KEY NOT NULL,
	`reconciliation_id` text NOT NULL,
	`product_id` text NOT NULL,
	`available_quantity` integer NOT NULL,
	`physical_remaining` integer NOT NULL,
	`returned_quantity` integer DEFAULT 0 NOT NULL,
	`damaged_quantity` integer DEFAULT 0 NOT NULL,
	`lost_quantity` integer DEFAULT 0 NOT NULL,
	`sold_quantity` integer NOT NULL,
	`selling_price_snapshot` integer NOT NULL,
	`commission_bps_snapshot` integer NOT NULL,
	`gross_sales` integer NOT NULL,
	`commission_amount` integer NOT NULL,
	`net_sales` integer NOT NULL,
	`damage_responsibility` text NOT NULL,
	`loss_responsibility` text NOT NULL,
	`damage_charge_snapshot` integer DEFAULT 0 NOT NULL,
	`loss_charge_snapshot` integer DEFAULT 0 NOT NULL,
	`damage_charge_total` integer DEFAULT 0 NOT NULL,
	`loss_charge_total` integer DEFAULT 0 NOT NULL,
	`return_condition` text DEFAULT 'Baik / Layak Jual' NOT NULL,
	`line_notes` text DEFAULT '' NOT NULL,
	FOREIGN KEY (`reconciliation_id`) REFERENCES `reconciliations`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`product_id`) REFERENCES `products`(`id`) ON UPDATE no action ON DELETE restrict,
	CONSTRAINT "reconciliation_items_available_chk" CHECK("reconciliation_items"."available_quantity" >= 0),
	CONSTRAINT "reconciliation_items_physical_chk" CHECK("reconciliation_items"."physical_remaining" >= 0),
	CONSTRAINT "reconciliation_items_returned_chk" CHECK("reconciliation_items"."returned_quantity" >= 0),
	CONSTRAINT "reconciliation_items_damaged_chk" CHECK("reconciliation_items"."damaged_quantity" >= 0),
	CONSTRAINT "reconciliation_items_lost_chk" CHECK("reconciliation_items"."lost_quantity" >= 0),
	CONSTRAINT "reconciliation_items_sold_chk" CHECK("reconciliation_items"."sold_quantity" >= 0),
	CONSTRAINT "reconciliation_items_price_chk" CHECK("reconciliation_items"."selling_price_snapshot" >= 0),
	CONSTRAINT "reconciliation_items_commission_chk" CHECK("reconciliation_items"."commission_bps_snapshot" >= 0 AND "reconciliation_items"."commission_bps_snapshot" <= 10000),
	CONSTRAINT "reconciliation_items_damage_charge_chk" CHECK("reconciliation_items"."damage_charge_snapshot" >= 0),
	CONSTRAINT "reconciliation_items_loss_charge_chk" CHECK("reconciliation_items"."loss_charge_snapshot" >= 0)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `reconciliation_items_rec_product_idx` ON `reconciliation_items` (`reconciliation_id`,`product_id`);--> statement-breakpoint
CREATE INDEX `reconciliation_items_product_idx` ON `reconciliation_items` (`product_id`);--> statement-breakpoint
CREATE TABLE `reconciliations` (
	`id` text PRIMARY KEY NOT NULL,
	`partner_id` text NOT NULL,
	`reference_number` text,
	`period_start` text NOT NULL,
	`period_end` text NOT NULL,
	`status` text DEFAULT 'DRAFT' NOT NULL,
	`notes` text DEFAULT '' NOT NULL,
	`reversal_reason` text,
	`finalized_at` text,
	`reversed_at` text,
	`created_by` text NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`partner_id`) REFERENCES `partners`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`created_by`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE restrict
);
--> statement-breakpoint
CREATE UNIQUE INDEX `reconciliations_reference_unique_idx` ON `reconciliations` (`reference_number`) WHERE "reconciliations"."reference_number" IS NOT NULL;--> statement-breakpoint
CREATE INDEX `reconciliations_partner_period_idx` ON `reconciliations` (`partner_id`,`period_start`,`period_end`);--> statement-breakpoint
CREATE INDEX `reconciliations_status_idx` ON `reconciliations` (`status`,`created_at`);--> statement-breakpoint
CREATE TABLE `return_records` (
	`id` text PRIMARY KEY NOT NULL,
	`partner_id` text NOT NULL,
	`reconciliation_item_id` text,
	`product_id` text NOT NULL,
	`quantity` integer NOT NULL,
	`condition` text NOT NULL,
	`status` text DEFAULT 'IN_TRANSIT' NOT NULL,
	`reported_at` text NOT NULL,
	`received_at` text,
	`received_by` text,
	`notes` text DEFAULT '' NOT NULL,
	`created_by` text NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`partner_id`) REFERENCES `partners`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`reconciliation_item_id`) REFERENCES `reconciliation_items`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`product_id`) REFERENCES `products`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`received_by`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`created_by`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE restrict,
	CONSTRAINT "return_records_quantity_positive_chk" CHECK("return_records"."quantity" > 0)
);
--> statement-breakpoint
CREATE INDEX `return_records_partner_status_idx` ON `return_records` (`partner_id`,`status`);--> statement-breakpoint
CREATE INDEX `return_records_rec_item_idx` ON `return_records` (`reconciliation_item_id`);