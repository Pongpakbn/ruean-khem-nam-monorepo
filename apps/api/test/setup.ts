import { sql } from 'drizzle-orm';
import { beforeEach } from 'vitest';
import { getDb } from '../src/db.ts';

beforeEach(async () => {
  await getDb().execute(
    sql`truncate nights, activity_log, bookings, customers, holidays, settings, files, payments, items,
      item_checks, repairs, expenses, water_reports, site_photos, notices restart identity`,
  );
});
