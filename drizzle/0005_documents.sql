CREATE TABLE `documents` (
	`id` text PRIMARY KEY NOT NULL,
	`document_type` text NOT NULL,
	`entity_type` text NOT NULL,
	`entity_id` text NOT NULL,
	`file_name` text NOT NULL,
	`file_path` text NOT NULL,
	`version` integer NOT NULL,
	`checksum` text NOT NULL,
	`byte_size` integer NOT NULL,
	`generated_at` text NOT NULL,
	`generated_by` text NOT NULL,
	FOREIGN KEY (`generated_by`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE restrict,
	CONSTRAINT "documents_version_positive_chk" CHECK("documents"."version" >= 1),
	CONSTRAINT "documents_byte_size_positive_chk" CHECK("documents"."byte_size" > 0)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `documents_entity_version_idx` ON `documents` (`entity_type`,`entity_id`,`version`);--> statement-breakpoint
CREATE INDEX `documents_entity_idx` ON `documents` (`entity_type`,`entity_id`,`generated_at`);