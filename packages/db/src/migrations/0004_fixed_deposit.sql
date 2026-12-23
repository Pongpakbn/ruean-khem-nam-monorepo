-- มัดจำเป็นยอดเดียวต่อการจอง รายการเดิมคงยอดมัดจำที่ตกลงไว้
UPDATE "bookings" SET "rates" = ("rates" - 'depositPercent' - 'depositMinimum') || jsonb_build_object('depositAmount', "deposit") WHERE NOT "rates" ? 'depositAmount';--> statement-breakpoint
DELETE FROM "settings" WHERE "key" IN ('depositPercent', 'depositMinimum');
