PRAGMA foreign_keys=OFF;--> statement-breakpoint
CREATE TABLE `__new_products` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`sku` text,
	`default_selling_price` integer NOT NULL,
	`default_commission_bps` integer NOT NULL,
	`default_damage_charge` integer,
	`default_loss_charge` integer,
	`unit` text DEFAULT 'pcs' NOT NULL,
	`is_active` integer DEFAULT true NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	CONSTRAINT "products_price_non_negative_chk" CHECK("__new_products"."default_selling_price" >= 0),
	CONSTRAINT "products_commission_bps_range_chk" CHECK("__new_products"."default_commission_bps" >= 0 AND "__new_products"."default_commission_bps" <= 10000),
	CONSTRAINT "products_damage_charge_chk" CHECK("__new_products"."default_damage_charge" IS NULL OR "__new_products"."default_damage_charge" >= 0),
	CONSTRAINT "products_loss_charge_chk" CHECK("__new_products"."default_loss_charge" IS NULL OR "__new_products"."default_loss_charge" >= 0)
);
--> statement-breakpoint
INSERT INTO `__new_products`("id", "name", "sku", "default_selling_price", "default_commission_bps", "default_damage_charge", "default_loss_charge", "unit", "is_active", "created_at", "updated_at") SELECT "id", "name", "sku", "default_selling_price", "default_commission_bps", NULL, NULL, "unit", "is_active", "created_at", "updated_at" FROM `products`;--> statement-breakpoint
DROP TABLE `products`;--> statement-breakpoint
ALTER TABLE `__new_products` RENAME TO `products`;--> statement-breakpoint
PRAGMA foreign_keys=ON;--> statement-breakpoint
CREATE UNIQUE INDEX `products_sku_unique_idx` ON `products` (`sku`) WHERE "products"."sku" IS NOT NULL;--> statement-breakpoint
CREATE INDEX `products_name_idx` ON `products` (`name`);--> statement-breakpoint
CREATE INDEX `products_active_idx` ON `products` (`is_active`);