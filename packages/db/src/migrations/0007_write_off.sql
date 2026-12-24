ALTER TABLE "bookings" ADD COLUMN "written_off" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "bookings" ADD CONSTRAINT "booking_written_off" CHECK ("bookings"."written_off" >= 0);