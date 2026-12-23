ALTER TABLE `users` ADD `is_admin` integer DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE `users` ADD `token_version` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
-- The first account (the lowest id) created this deployment, so it is the admin.
UPDATE `users` SET `is_admin` = true WHERE `id` = (SELECT MIN(`id`) FROM `users`);
