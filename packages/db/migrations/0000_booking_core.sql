CREATE TABLE `activity_log` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`at` integer NOT NULL,
	`actor` text NOT NULL,
	`action` text NOT NULL,
	`booking_id` text,
	`detail` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX `activity_booking` ON `activity_log` (`booking_id`);--> statement-breakpoint
CREATE TABLE `bookings` (
	`id` text PRIMARY KEY NOT NULL,
	`version` integer DEFAULT 1 NOT NULL,
	`customer_id` integer NOT NULL,
	`guest_name` text NOT NULL,
	`check_in` text NOT NULL,
	`check_out` text NOT NULL,
	`cabin` integer NOT NULL,
	`camp_guests` integer NOT NULL,
	`extra_beds` integer NOT NULL,
	`status` text NOT NULL,
	`source` text NOT NULL,
	`note` text DEFAULT '' NOT NULL,
	`rates` text NOT NULL,
	`total` integer NOT NULL,
	`deposit` integer NOT NULL,
	`deposit_waived` integer DEFAULT false NOT NULL,
	`deposit_paid` integer DEFAULT 0 NOT NULL,
	`hold_expires_at` integer,
	`original_check_in` text NOT NULL,
	`late_moves` integer DEFAULT 0 NOT NULL,
	`cancelled_by` text,
	`cancel_reason` text,
	`refund_due` integer,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`customer_id`) REFERENCES `customers`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "booking_version" CHECK("bookings"."version" > 0),
	CONSTRAINT "booking_dates" CHECK("bookings"."check_out" > "bookings"."check_in"),
	CONSTRAINT "booking_money" CHECK("bookings"."total" >= 0 and "bookings"."deposit" >= 0 and "bookings"."deposit_paid" >= 0)
);
--> statement-breakpoint
CREATE INDEX `bookings_check_in` ON `bookings` (`check_in`);--> statement-breakpoint
CREATE INDEX `bookings_status_hold` ON `bookings` (`status`,`hold_expires_at`);--> statement-breakpoint
CREATE INDEX `bookings_customer` ON `bookings` (`customer_id`);--> statement-breakpoint
CREATE TABLE `customers` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`name` text NOT NULL,
	`phone` text NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `customers_phone_unique` ON `customers` (`phone`);--> statement-breakpoint
CREATE TABLE `holidays` (
	`date` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `nights` (
	`night` text PRIMARY KEY NOT NULL,
	`booking_id` text,
	`closed_reason` text,
	FOREIGN KEY (`booking_id`) REFERENCES `bookings`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "night_owner" CHECK(("nights"."booking_id" is null) <> ("nights"."closed_reason" is null))
);
--> statement-breakpoint
CREATE INDEX `nights_booking` ON `nights` (`booking_id`);--> statement-breakpoint
CREATE TABLE `settings` (
	`key` text PRIMARY KEY NOT NULL,
	`value` text NOT NULL
);
