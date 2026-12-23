CREATE TABLE "expenses" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "expenses_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"spent_on" date NOT NULL,
	"category" text NOT NULL,
	"amount" integer NOT NULL,
	"note" text NOT NULL,
	"file_id" text,
	"repair_id" integer,
	"created_at" bigint NOT NULL,
	"created_by" text NOT NULL,
	CONSTRAINT "expense_amount" CHECK ("expenses"."amount" > 0)
);
--> statement-breakpoint
CREATE TABLE "files" (
	"id" text PRIMARY KEY NOT NULL,
	"kind" text NOT NULL,
	"mime" text NOT NULL,
	"data" "bytea" NOT NULL,
	"booking_id" text,
	"created_at" bigint NOT NULL,
	"created_by" text NOT NULL,
	CONSTRAINT "slip_booking" CHECK (("files"."kind" = 'slip') = ("files"."booking_id" is not null))
);
--> statement-breakpoint
CREATE TABLE "item_checks" (
	"booking_id" text PRIMARY KEY NOT NULL,
	"at" bigint NOT NULL,
	"actor" text NOT NULL,
	"issues" jsonb NOT NULL
);
--> statement-breakpoint
CREATE TABLE "items" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "items_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"name" text NOT NULL,
	"kind" text NOT NULL,
	"location" text NOT NULL,
	"quantity" integer NOT NULL,
	"low_at" integer,
	"condition" text NOT NULL,
	"in_check" boolean NOT NULL,
	"note" text NOT NULL,
	"file_id" text,
	"archived_at" bigint,
	"created_at" bigint NOT NULL,
	CONSTRAINT "item_quantity" CHECK ("items"."quantity" >= 0)
);
--> statement-breakpoint
CREATE TABLE "notices" (
	"key" text PRIMARY KEY NOT NULL,
	"at" bigint NOT NULL
);
--> statement-breakpoint
CREATE TABLE "payments" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "payments_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"booking_id" text NOT NULL,
	"kind" text NOT NULL,
	"method" text NOT NULL,
	"amount" integer NOT NULL,
	"paid_on" date NOT NULL,
	"created_at" bigint NOT NULL,
	"created_by" text NOT NULL,
	CONSTRAINT "payment_amount" CHECK ("payments"."amount" > 0)
);
--> statement-breakpoint
CREATE TABLE "repairs" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "repairs_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"item_id" integer,
	"booking_id" text,
	"title" text NOT NULL,
	"note" text NOT NULL,
	"reported_on" date NOT NULL,
	"done_on" date
);
--> statement-breakpoint
CREATE TABLE "site_photos" (
	"file_id" text PRIMARY KEY NOT NULL,
	"caption" text NOT NULL,
	"position" integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE "water_reports" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "water_reports_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"at" bigint NOT NULL,
	"actor" text NOT NULL,
	"level" text NOT NULL,
	"note" text NOT NULL
);
--> statement-breakpoint
ALTER TABLE "bookings" ADD COLUMN "refunded_on" date;--> statement-breakpoint
ALTER TABLE "customers" ADD COLUMN "note" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "customers" ADD COLUMN "heard_from" text;--> statement-breakpoint
ALTER TABLE "expenses" ADD CONSTRAINT "expenses_file_id_files_id_fk" FOREIGN KEY ("file_id") REFERENCES "public"."files"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "expenses" ADD CONSTRAINT "expenses_repair_id_repairs_id_fk" FOREIGN KEY ("repair_id") REFERENCES "public"."repairs"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "files" ADD CONSTRAINT "files_booking_id_bookings_id_fk" FOREIGN KEY ("booking_id") REFERENCES "public"."bookings"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "item_checks" ADD CONSTRAINT "item_checks_booking_id_bookings_id_fk" FOREIGN KEY ("booking_id") REFERENCES "public"."bookings"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "items" ADD CONSTRAINT "items_file_id_files_id_fk" FOREIGN KEY ("file_id") REFERENCES "public"."files"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payments" ADD CONSTRAINT "payments_booking_id_bookings_id_fk" FOREIGN KEY ("booking_id") REFERENCES "public"."bookings"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "repairs" ADD CONSTRAINT "repairs_item_id_items_id_fk" FOREIGN KEY ("item_id") REFERENCES "public"."items"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "repairs" ADD CONSTRAINT "repairs_booking_id_bookings_id_fk" FOREIGN KEY ("booking_id") REFERENCES "public"."bookings"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "site_photos" ADD CONSTRAINT "site_photos_file_id_files_id_fk" FOREIGN KEY ("file_id") REFERENCES "public"."files"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "expenses_spent_on" ON "expenses" USING btree ("spent_on");--> statement-breakpoint
CREATE INDEX "files_booking" ON "files" USING btree ("booking_id");--> statement-breakpoint
CREATE INDEX "payments_booking" ON "payments" USING btree ("booking_id");--> statement-breakpoint
CREATE INDEX "payments_paid_on" ON "payments" USING btree ("paid_on");--> statement-breakpoint
-- มัดจำที่รับไว้ก่อนมีตาราง payments ใช้วันที่กดรับจากประวัติ ไม่รู้วิธีจ่ายจึงถือว่าโอน
INSERT INTO "payments" ("booking_id", "kind", "method", "amount", "paid_on", "created_at", "created_by")
SELECT b."id", 'deposit', 'transfer', b."deposit_paid",
	(to_timestamp(coalesce(a."at", b."updated_at") / 1000.0) AT TIME ZONE 'Asia/Bangkok')::date,
	coalesce(a."at", b."updated_at"), coalesce(a."actor", 'system')
FROM "bookings" b
LEFT JOIN LATERAL (
	SELECT "at", "actor" FROM "activity_log"
	WHERE "booking_id" = b."id" AND "action" = 'receive_deposit' ORDER BY "id" DESC LIMIT 1
) a ON true
WHERE b."deposit_paid" > 0;
