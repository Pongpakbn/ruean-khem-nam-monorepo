import { sql } from 'drizzle-orm';
import { beforeEach } from 'vitest';
import { getDb } from '../src/db.ts';
import { resetLimits } from '../src/limits.ts';

beforeEach(async () => {
  resetLimits();
  await getDb().execute(
    sql`truncate nights, activity_log, bookings, customers, holidays, settings, files, payments, items,
      item_checks, repairs, expenses, water_reports, site_photos, notices, slip_refs, system_health restart identity`,
  );
});
