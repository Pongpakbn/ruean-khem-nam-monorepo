ALTER TABLE "items" ALTER COLUMN "kind" SET DEFAULT 'asset';--> statement-breakpoint
ALTER TABLE "bookings" ADD COLUMN "adults" integer;--> statement-breakpoint
ALTER TABLE "bookings" ADD COLUMN "children" integer;--> statement-breakpoint
ALTER TABLE "items" ADD COLUMN "unit_value" integer;