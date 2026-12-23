CREATE TABLE `business_profiles` (
	`id` text PRIMARY KEY NOT NULL,
	`business_name` text NOT NULL,
	`address` text DEFAULT '' NOT NULL,
	`phone` text DEFAULT '' NOT NULL,
	`logo_path` text,
	`timezone` text DEFAULT 'Asia/Makassar' NOT NULL,
	`document_settings` text DEFAULT '{}' NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `products` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`sku` text,
	`default_selling_price` integer NOT NULL,
	`default_commission_bps` integer NOT NULL,
	`unit` text DEFAULT 'pcs' NOT NULL,
	`is_active` integer DEFAULT true NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	CONSTRAINT "products_price_non_negative_chk" CHECK("products"."default_selling_price" >= 0),
	CONSTRAINT "products_commission_bps_range_chk" CHECK("products"."default_commission_bps" >= 0 AND "products"."default_commission_bps" <= 10000)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `products_sku_unique_idx` ON `products` (`sku`) WHERE "products"."sku" IS NOT NULL;--> statement-breakpoint
CREATE INDEX `products_name_idx` ON `products` (`name`);--> statement-breakpoint
CREATE INDEX `products_active_idx` ON `products` (`is_active`);--> statement-breakpoint
CREATE TABLE `partners` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`address` text DEFAULT '' NOT NULL,
	`whatsapp_number` text NOT NULL,
	`notes` text DEFAULT '' NOT NULL,
	`is_active` integer DEFAULT true NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX `partners_name_idx` ON `partners` (`name`);--> statement-breakpoint
CREATE INDEX `partners_active_idx` ON `partners` (`is_active`);--> statement-breakpoint
CREATE TABLE `partner_agreements` (
	`id` text PRIMARY KEY NOT NULL,
	`partner_id` text NOT NULL,
	`version_number` integer NOT NULL,
	`effective_from` text NOT NULL,
	`effective_until` text,
	`payment_mode` text NOT NULL,
	`return_terms` text DEFAULT '' NOT NULL,
	`damage_responsibility` text NOT NULL,
	`loss_responsibility` text NOT NULL,
	`damage_charge_value` integer,
	`loss_charge_value` integer,
	`notes` text DEFAULT '' NOT NULL,
	`status` text DEFAULT 'ACTIVE' NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`partner_id`) REFERENCES `partners`(`id`) ON UPDATE no action ON DELETE restrict,
	CONSTRAINT "partner_agreements_version_positive_chk" CHECK("partner_agreements"."version_number" >= 1),
	CONSTRAINT "partner_agreements_damage_charge_chk" CHECK("partner_agreements"."damage_charge_value" IS NULL OR "partner_agreements"."damage_charge_value" >= 0),
	CONSTRAINT "partner_agreements_loss_charge_chk" CHECK("partner_agreements"."loss_charge_value" IS NULL OR "partner_agreements"."loss_charge_value" >= 0)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `partner_agreements_one_active_idx` ON `partner_agreements` (`partner_id`) WHERE "partner_agreements"."status" = 'ACTIVE';--> statement-breakpoint
CREATE UNIQUE INDEX `partner_agreements_partner_version_idx` ON `partner_agreements` (`partner_id`,`version_number`);--> statement-breakpoint
CREATE INDEX `partner_agreements_partner_idx` ON `partner_agreements` (`partner_id`,`created_at`);--> statement-breakpoint
CREATE TABLE `partner_products` (
	`id` text PRIMARY KEY NOT NULL,
	`partner_id` text NOT NULL,
	`product_id` text NOT NULL,
	`selling_price` integer,
	`commission_bps` integer,
	`damage_charge_value` integer,
	`loss_charge_value` integer,
	`effective_from` text NOT NULL,
	`effective_until` text,
	`is_active` integer DEFAULT true NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`partner_id`) REFERENCES `partners`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`product_id`) REFERENCES `products`(`id`) ON UPDATE no action ON DELETE restrict,
	CONSTRAINT "partner_products_selling_price_chk" CHECK("partner_products"."selling_price" IS NULL OR "partner_products"."selling_price" >= 0),
	CONSTRAINT "partner_products_commission_bps_chk" CHECK("partner_products"."commission_bps" IS NULL OR ("partner_products"."commission_bps" >= 0 AND "partner_products"."commission_bps" <= 10000)),
	CONSTRAINT "partner_products_damage_charge_chk" CHECK("partner_products"."damage_charge_value" IS NULL OR "partner_products"."damage_charge_value" >= 0),
	CONSTRAINT "partner_products_loss_charge_chk" CHECK("partner_products"."loss_charge_value" IS NULL OR "partner_products"."loss_charge_value" >= 0)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `partner_products_one_active_idx` ON `partner_products` (`partner_id`,`product_id`) WHERE "partner_products"."is_active" = 1;--> statement-breakpoint
CREATE INDEX `partner_products_lookup_idx` ON `partner_products` (`partner_id`,`product_id`,`is_active`);