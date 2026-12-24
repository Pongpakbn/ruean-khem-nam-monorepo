CREATE TABLE "slip_refs" (
	"ref" text PRIMARY KEY NOT NULL,
	"booking_id" text NOT NULL,
	"rejected" boolean DEFAULT false NOT NULL,
	"created_at" bigint NOT NULL
);
--> statement-breakpoint
CREATE TABLE "system_health" (
	"key" text PRIMARY KEY NOT NULL,
	"ok_at" bigint,
	"failed_at" bigint,
	"message" text DEFAULT '' NOT NULL
);
--> statement-breakpoint
ALTER TABLE "bookings" ADD COLUMN "expired_at" bigint;--> statement-breakpoint
ALTER TABLE "bookings" ADD COLUMN "slip_at" bigint;--> statement-breakpoint
ALTER TABLE "bookings" ADD COLUMN "public_token" text;--> statement-breakpoint
ALTER TABLE "bookings" ADD COLUMN "request_key" text;--> statement-breakpoint
ALTER TABLE "files" ADD COLUMN "slip_check" text;--> statement-breakpoint
ALTER TABLE "slip_refs" ADD CONSTRAINT "slip_refs_booking_id_bookings_id_fk" FOREIGN KEY ("booking_id") REFERENCES "public"."bookings"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "slip_refs_booking" ON "slip_refs" USING btree ("booking_id");--> statement-breakpoint
CREATE UNIQUE INDEX "bookings_web_open" ON "bookings" USING btree ("customer_id") WHERE "bookings"."source" = 'web' and "bookings"."status" in ('pending_deposit', 'pending_review');--> statement-breakpoint
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_public_token_unique" UNIQUE("public_token");--> statement-breakpoint
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_request_key_unique" UNIQUE("request_key");--> statement-breakpoint
-- สลิปที่รอตรวจอยู่ก่อนอัปเดต นับเวลาจากรูปแรกที่แนบ
UPDATE "bookings" SET "slip_at" = coalesce((SELECT min("created_at") FROM "files" WHERE "files"."booking_id" = "bookings"."id"), "updated_at") WHERE "status" = 'pending_review';
