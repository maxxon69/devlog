CREATE TABLE `code_briefs` (
	`task_id` integer PRIMARY KEY NOT NULL,
	`sha` text NOT NULL,
	`brief` text NOT NULL,
	`trace` text NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`task_id`) REFERENCES `tasks`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `linked_repos` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`owner` text NOT NULL,
	`name` text NOT NULL,
	`branch` text NOT NULL,
	`sha` text NOT NULL,
	`file_count` integer NOT NULL,
	`indexed_file_count` integer NOT NULL,
	`total_bytes` integer NOT NULL,
	`synced_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `repo_files` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`repo_id` integer NOT NULL,
	`path` text NOT NULL,
	`size` integer NOT NULL,
	`skipped` text,
	`content` text,
	FOREIGN KEY (`repo_id`) REFERENCES `linked_repos`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `repo_files_repo_id_idx` ON `repo_files` (`repo_id`);