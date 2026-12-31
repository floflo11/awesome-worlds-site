CREATE TABLE `readers` (
	`email` text PRIMARY KEY NOT NULL COLLATE NOCASE,
	`id` text NOT NULL UNIQUE,
	`status` text NOT NULL,
	`confirm` text NOT NULL DEFAULT '',
	`asked_at` integer NOT NULL,
	`joined_at` integer
);
--> statement-breakpoint
CREATE INDEX `readers_status_idx` ON `readers` (`status`);
