CREATE TABLE `consignment_items` (
	`id` text PRIMARY KEY NOT NULL,
	`consignment_id` text NOT NULL,
	`product_id` text NOT NULL,
	`quantity` integer NOT NULL,
	`selling_price_snapshot` integer NOT NULL,
	`commission_bps_snapshot` integer NOT NULL,
	`agreement_snapshot` text NOT NULL,
	`line_notes` text DEFAULT '' NOT NULL,
	FOREIGN KEY (`consignment_id`) REFERENCES `consignments`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`product_id`) REFERENCES `products`(`id`) ON UPDATE no action ON DELETE restrict,
	CONSTRAINT "consignment_items_quantity_positive_chk" CHECK("consignment_items"."quantity" > 0),
	CONSTRAINT "consignment_items_selling_price_chk" CHECK("consignment_items"."selling_price_snapshot" >= 0),
	CONSTRAINT "consignment_items_commission_bps_chk" CHECK("consignment_items"."commission_bps_snapshot" >= 0 AND "consignment_items"."commission_bps_snapshot" <= 10000)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `consignment_items_consignment_product_idx` ON `consignment_items` (`consignment_id`,`product_id`);--> statement-breakpoint
CREATE INDEX `consignment_items_product_idx` ON `consignment_items` (`product_id`);--> statement-breakpoint
CREATE TABLE `consignments` (
	`id` text PRIMARY KEY NOT NULL,
	`partner_id` text NOT NULL,
	`reference_number` text,
	`consignment_date` text NOT NULL,
	`status` text DEFAULT 'DRAFT' NOT NULL,
	`notes` text DEFAULT '' NOT NULL,
	`reversal_reason` text,
	`confirmed_at` text,
	`reversed_at` text,
	`created_by` text NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`partner_id`) REFERENCES `partners`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`created_by`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE restrict
);
--> statement-breakpoint
CREATE UNIQUE INDEX `consignments_reference_unique_idx` ON `consignments` (`reference_number`) WHERE "consignments"."reference_number" IS NOT NULL;--> statement-breakpoint
CREATE INDEX `consignments_partner_date_idx` ON `consignments` (`partner_id`,`consignment_date`);--> statement-breakpoint
CREATE INDEX `consignments_status_idx` ON `consignments` (`status`,`created_at`);--> statement-breakpoint
CREATE TABLE `stock_ledger` (
	`id` text PRIMARY KEY NOT NULL,
	`partner_id` text,
	`product_id` text NOT NULL,
	`source_type` text NOT NULL,
	`source_id` text NOT NULL,
	`location_from` text,
	`location_to` text,
	`quantity` integer NOT NULL,
	`occurred_at` text NOT NULL,
	`created_by` text NOT NULL,
	`notes` text DEFAULT '' NOT NULL,
	`created_at` text NOT NULL,
	FOREIGN KEY (`partner_id`) REFERENCES `partners`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`product_id`) REFERENCES `products`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`created_by`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE restrict,
	CONSTRAINT "stock_ledger_quantity_positive_chk" CHECK("stock_ledger"."quantity" > 0),
	CONSTRAINT "stock_ledger_has_location_chk" CHECK("stock_ledger"."location_from" IS NOT NULL OR "stock_ledger"."location_to" IS NOT NULL)
);
--> statement-breakpoint
CREATE INDEX `stock_ledger_partner_product_idx` ON `stock_ledger` (`partner_id`,`product_id`,`occurred_at`);--> statement-breakpoint
CREATE INDEX `stock_ledger_source_idx` ON `stock_ledger` (`source_type`,`source_id`);--> statement-breakpoint
CREATE INDEX `stock_ledger_occurred_idx` ON `stock_ledger` (`occurred_at`);