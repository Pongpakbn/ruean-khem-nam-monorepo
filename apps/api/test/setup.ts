import { rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { backupFolder } from '@rkn/db/backup-files';
import { sql } from 'drizzle-orm';
import { beforeEach } from 'vitest';
import { getDb } from '../src/db.ts';
import { resetLimits } from '../src/limits.ts';

beforeEach(async () => {
  resetLimits();
  // กันพลาดไปลบโฟลเดอร์สำรองจริง
  const folder = backupFolder();
  if (!folder.startsWith(tmpdir())) throw new Error('BACKUP_DIR ของเทสต์ต้องอยู่ในโฟลเดอร์ชั่วคราว');
  await rm(folder, { recursive: true, force: true });
  await getDb().execute(
    sql`truncate nights, activity_log, bookings, customers, holidays, settings, files, payments, items,
      item_checks, repairs, expenses, water_reports, site_photos, notices, slip_refs, system_health restart identity`,
  );
});
