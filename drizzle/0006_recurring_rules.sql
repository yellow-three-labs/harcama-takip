CREATE TABLE `recurring_rules` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`type` text NOT NULL,
	`account_id` text NOT NULL,
	`to_account_id` text,
	`category_id` text,
	`amount_minor` integer,
	`note` text,
	`frequency` text,
	`day_of_month` integer,
	`weekday` integer,
	`month_of_year` integer,
	`next_due_date` integer,
	`end_date` integer,
	`paused` integer DEFAULT false NOT NULL,
	`currency` text DEFAULT 'TRY' NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	`deleted_at` integer,
	FOREIGN KEY (`account_id`) REFERENCES `accounts`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`category_id`) REFERENCES `categories`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `recurring_rules_due_idx` ON `recurring_rules` (`deleted_at`,`next_due_date`);--> statement-breakpoint
ALTER TABLE `transactions` ADD `recurring_rule_id` text REFERENCES recurring_rules(id);--> statement-breakpoint
CREATE INDEX `transactions_recurring_idx` ON `transactions` (`recurring_rule_id`);