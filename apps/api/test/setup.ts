import { sql } from 'drizzle-orm';
import { beforeEach } from 'vitest';
import { getDb } from '../src/db.ts';

beforeEach(async () => {
  await getDb().execute(
    sql`truncate nights, activity_log, bookings, customers, holidays, settings restart identity`,
  );
});
