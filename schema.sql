CREATE TABLE `tickets` (
	`id` text PRIMARY KEY NOT NULL,
	`room` text NOT NULL,
	`seat` integer NOT NULL,
	`basket` text NOT NULL,
	`total` integer NOT NULL,
	`state` integer DEFAULT 0 NOT NULL,
	`time` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `room_time` ON `tickets` (`room`,`time`);--> statement-breakpoint
CREATE INDEX `expiry` ON `tickets` (`time`);
CREATE TABLE `attempts` (
	`key` text PRIMARY KEY NOT NULL,
	`n` integer NOT NULL,
	`expires` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `staff_sessions` (
	`token` text PRIMARY KEY NOT NULL,
	`role` text NOT NULL,
	`expires` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `cafe_tables` (
	`seat` integer PRIMARY KEY NOT NULL,
	`room` text NOT NULL,
	`busy` integer NOT NULL,
	`request` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `cafe_tables_room_unique` ON `cafe_tables` (`room`);