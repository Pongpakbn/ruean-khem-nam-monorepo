CREATE TABLE "activity_log" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "activity_log_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"at" bigint NOT NULL,
	"actor" text NOT NULL,
	"action" text NOT NULL,
	"booking_id" text,
	"detail" json NOT NULL
);
--> statement-breakpoint
CREATE TABLE "bookings" (
	"id" text PRIMARY KEY NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"customer_id" integer NOT NULL,
	"guest_name" text NOT NULL,
	"check_in" date NOT NULL,
	"check_out" date NOT NULL,
	"cabin" boolean NOT NULL,
	"camp_guests" integer NOT NULL,
	"extra_beds" integer NOT NULL,
	"status" text NOT NULL,
	"source" text NOT NULL,
	"note" text DEFAULT '' NOT NULL,
	"rates" jsonb NOT NULL,
	"total" integer NOT NULL,
	"deposit" integer NOT NULL,
	"deposit_waived" boolean DEFAULT false NOT NULL,
	"deposit_paid" integer DEFAULT 0 NOT NULL,
	"hold_expires_at" bigint,
	"original_check_in" date NOT NULL,
	"late_moves" integer DEFAULT 0 NOT NULL,
	"cancelled_by" text,
	"cancel_reason" text,
	"refund_due" integer,
	"created_at" bigint NOT NULL,
	"updated_at" bigint NOT NULL,
	CONSTRAINT "booking_version" CHECK ("bookings"."version" > 0),
	CONSTRAINT "booking_dates" CHECK ("bookings"."check_out" > "bookings"."check_in"),
	CONSTRAINT "booking_money" CHECK ("bookings"."total" >= 0 and "bookings"."deposit" >= 0 and "bookings"."deposit_paid" >= 0)
);
--> statement-breakpoint
CREATE TABLE "customers" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "customers_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"name" text NOT NULL,
	"phone" text NOT NULL,
	"created_at" bigint NOT NULL,
	CONSTRAINT "customers_phone_unique" UNIQUE("phone")
);
--> statement-breakpoint
CREATE TABLE "holidays" (
	"date" date PRIMARY KEY NOT NULL,
	"name" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "nights" (
	"night" date PRIMARY KEY NOT NULL,
	"booking_id" text,
	"closed_reason" text,
	CONSTRAINT "night_owner" CHECK (("nights"."booking_id" is null) <> ("nights"."closed_reason" is null))
);
--> statement-breakpoint
CREATE TABLE "settings" (
	"key" text PRIMARY KEY NOT NULL,
	"value" jsonb NOT NULL
);
--> statement-breakpoint
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_customer_id_customers_id_fk" FOREIGN KEY ("customer_id") REFERENCES "public"."customers"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "nights" ADD CONSTRAINT "nights_booking_id_bookings_id_fk" FOREIGN KEY ("booking_id") REFERENCES "public"."bookings"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "activity_booking" ON "activity_log" USING btree ("booking_id");--> statement-breakpoint
CREATE INDEX "bookings_check_in" ON "bookings" USING btree ("check_in");--> statement-breakpoint
CREATE INDEX "bookings_status_hold" ON "bookings" USING btree ("status","hold_expires_at");--> statement-breakpoint
CREATE INDEX "bookings_customer" ON "bookings" USING btree ("customer_id");--> statement-breakpoint
CREATE INDEX "nights_booking" ON "nights" USING btree ("booking_id");