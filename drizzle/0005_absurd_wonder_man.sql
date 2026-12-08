ALTER TABLE `transactions` ADD `parent_transaction_id` text;--> statement-breakpoint
CREATE INDEX `transactions_parent_idx` ON `transactions` (`parent_transaction_id`);