CREATE TABLE `invoice_items` (
	`id` text PRIMARY KEY NOT NULL,
	`invoice_id` text NOT NULL,
	`reconciliation_item_id` text,
	`description` text NOT NULL,
	`quantity` integer NOT NULL,
	`unit_value` integer NOT NULL,
	`line_amount` integer NOT NULL,
	`item_type` text NOT NULL,
	FOREIGN KEY (`invoice_id`) REFERENCES `invoices`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`reconciliation_item_id`) REFERENCES `reconciliation_items`(`id`) ON UPDATE no action ON DELETE restrict,
	CONSTRAINT "invoice_items_quantity_chk" CHECK("invoice_items"."quantity" >= 0)
);
--> statement-breakpoint
CREATE INDEX `invoice_items_invoice_idx` ON `invoice_items` (`invoice_id`);--> statement-breakpoint
CREATE INDEX `invoice_items_rec_item_idx` ON `invoice_items` (`reconciliation_item_id`);--> statement-breakpoint
CREATE TABLE `invoice_reconciliations` (
	`id` text PRIMARY KEY NOT NULL,
	`invoice_id` text NOT NULL,
	`reconciliation_id` text NOT NULL,
	`is_active` integer DEFAULT true NOT NULL,
	`created_at` text NOT NULL,
	FOREIGN KEY (`invoice_id`) REFERENCES `invoices`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`reconciliation_id`) REFERENCES `reconciliations`(`id`) ON UPDATE no action ON DELETE restrict
);
--> statement-breakpoint
CREATE UNIQUE INDEX `invoice_reconciliations_one_active_idx` ON `invoice_reconciliations` (`reconciliation_id`) WHERE "invoice_reconciliations"."is_active" = 1;--> statement-breakpoint
CREATE INDEX `invoice_reconciliations_invoice_idx` ON `invoice_reconciliations` (`invoice_id`);--> statement-breakpoint
CREATE TABLE `invoices` (
	`id` text PRIMARY KEY NOT NULL,
	`partner_id` text NOT NULL,
	`invoice_number` text,
	`billing_mode` text NOT NULL,
	`issue_date` text NOT NULL,
	`due_date` text,
	`subtotal_sales` integer NOT NULL,
	`commission_total` integer NOT NULL,
	`additional_charges` integer DEFAULT 0 NOT NULL,
	`adjustments` integer DEFAULT 0 NOT NULL,
	`total_amount` integer NOT NULL,
	`status` text DEFAULT 'DRAFT' NOT NULL,
	`notes` text DEFAULT '' NOT NULL,
	`void_reason` text,
	`issued_at` text,
	`voided_at` text,
	`created_by` text NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`partner_id`) REFERENCES `partners`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`created_by`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE restrict,
	CONSTRAINT "invoices_subtotal_sales_chk" CHECK("invoices"."subtotal_sales" >= 0),
	CONSTRAINT "invoices_commission_total_chk" CHECK("invoices"."commission_total" >= 0),
	CONSTRAINT "invoices_additional_charges_chk" CHECK("invoices"."additional_charges" >= 0),
	CONSTRAINT "invoices_total_amount_chk" CHECK("invoices"."total_amount" >= 0)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `invoices_number_unique_idx` ON `invoices` (`invoice_number`) WHERE "invoices"."invoice_number" IS NOT NULL;--> statement-breakpoint
CREATE INDEX `invoices_partner_status_idx` ON `invoices` (`partner_id`,`status`);--> statement-breakpoint
CREATE INDEX `invoices_issue_date_idx` ON `invoices` (`issue_date`);--> statement-breakpoint
CREATE TABLE `payment_allocations` (
	`id` text PRIMARY KEY NOT NULL,
	`payment_id` text NOT NULL,
	`invoice_id` text NOT NULL,
	`allocated_amount` integer NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`payment_id`) REFERENCES `payments`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`invoice_id`) REFERENCES `invoices`(`id`) ON UPDATE no action ON DELETE restrict,
	CONSTRAINT "payment_allocations_positive_chk" CHECK("payment_allocations"."allocated_amount" > 0)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `payment_allocations_payment_invoice_idx` ON `payment_allocations` (`payment_id`,`invoice_id`);--> statement-breakpoint
CREATE INDEX `payment_allocations_invoice_idx` ON `payment_allocations` (`invoice_id`);--> statement-breakpoint
CREATE TABLE `payments` (
	`id` text PRIMARY KEY NOT NULL,
	`partner_id` text NOT NULL,
	`payment_number` text NOT NULL,
	`payment_date` text NOT NULL,
	`amount` integer NOT NULL,
	`payment_method` text NOT NULL,
	`reference` text DEFAULT '' NOT NULL,
	`notes` text DEFAULT '' NOT NULL,
	`status` text DEFAULT 'RECORDED' NOT NULL,
	`reversal_reason` text,
	`reversed_at` text,
	`created_by` text NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`partner_id`) REFERENCES `partners`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`created_by`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE restrict,
	CONSTRAINT "payments_amount_positive_chk" CHECK("payments"."amount" > 0)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `payments_number_unique_idx` ON `payments` (`payment_number`);--> statement-breakpoint
CREATE INDEX `payments_partner_date_idx` ON `payments` (`partner_id`,`payment_date`);--> statement-breakpoint
CREATE INDEX `payments_status_idx` ON `payments` (`status`);