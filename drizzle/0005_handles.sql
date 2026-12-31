CREATE TABLE `handles` (
	`user_id` text PRIMARY KEY NOT NULL,
	`handle` text NOT NULL COLLATE NOCASE UNIQUE,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
ALTER TABLE `comments` ADD `parent` text NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE `submissions` ADD `user_id` text NOT NULL DEFAULT '';
