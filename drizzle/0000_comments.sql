CREATE TABLE `comments` (
	`id` text PRIMARY KEY NOT NULL,
	`world` text NOT NULL,
	`user_id` text NOT NULL,
	`name` text NOT NULL,
	`body` text NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `comments_world_idx` ON `comments` (`world`,`created_at`);
--> statement-breakpoint
CREATE INDEX `comments_user_idx` ON `comments` (`user_id`,`created_at`);
