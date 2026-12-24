import { execFile } from 'node:child_process';
import { readdir, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { backup } from '@rkn/db/backup';
import { backupFolder } from '@rkn/db/backup-files';
import { systemHealth } from '@rkn/db/schema';
import { databaseUrl } from '@rkn/db/url';
import { todayInThailand } from '@rkn/shared';
import { eq } from 'drizzle-orm';
import type { Db } from './db.ts';
import { reportHealth } from './health.ts';
import { AppError } from './http.ts';
import { lineReady, sendOnce } from './line.ts';

const run = promisify(execFile);
const PREFIX = 'daily';
/** ไฟล์ในเครื่องเก็บไว้กี่วันล่าสุด */
const KEEP_DAYS = 14;
/** ความยาวของ daily-2026-12-24 ที่ขึ้นต้นชื่อไฟล์ */
const DAY_LENGTH = `${PREFIX}-2026-12-24`.length;
/** ไฟล์นอกบ้านเก็บไว้กี่วัน ในไฟล์มีสลิปที่ระบบลบไปแล้ว จึงไม่เก็บตลอดไป */
const KEEP_REMOTE = '90d';

/** เก็บไฟล์ล่าสุดของแต่ละวัน วันที่ส่งออกนอกบ้านไม่ได้จะมีไฟล์ใหม่ทุกชั่วโมง นับเป็นไฟล์แล้วของวันก่อนจะหาย */
async function removeOld(folder: string) {
  const files = (await readdir(folder)).filter((f) => f.startsWith(`${PREFIX}-`)).sort();
  const lastOfDay = new Map(files.map((f) => [f.slice(0, DAY_LENGTH), f]));
  const keep = new Set([...lastOfDay.values()].slice(-KEEP_DAYS));
  await Promise.all(files.filter((f) => !keep.has(f)).map((f) => rm(join(folder, f))));
}

/** ส่งไปเก็บนอกบ้านด้วย rclone ปลายทางต้องเป็นแบบเข้ารหัส (crypt) เพราะในไฟล์มีชื่อและเบอร์ลูกค้า */
async function copyAway(file: string, remote: string) {
  const rclone = (...args: string[]) => run('rclone', args, { timeout: 10 * 60_000 });
  try {
    await rclone('copy', file, remote);
    await rclone('delete', remote, '--include', `${PREFIX}-*`, '--min-age', KEEP_REMOTE);
  } catch (error) {
    console.error('ส่งไฟล์สำรองออกนอกบ้านไม่ได้', error);
    throw new AppError('not_allowed', 'สำรองในเครื่องได้ แต่ส่งไปเก็บนอกบ้านไม่ได้');
  }
}

/**
 * สำรองวันละครั้ง เรียกทุกชั่วโมง วันนี้สำเร็จแล้วไม่ทำซ้ำ ไม่สำเร็จจะลองใหม่ชั่วโมงหน้า
 * เปิดใช้เมื่อตั้ง BACKUP_DIR ไว้เท่านั้น
 */
export async function backupDaily(db: Db, now: number) {
  const { BACKUP_DIR, BACKUP_REMOTE: remote } = process.env;
  if (!BACKUP_DIR) return;
  const folder = backupFolder();
  const today = todayInThailand(now);
  const [last] = await db.select().from(systemHealth).where(eq(systemHealth.key, 'backup'));
  const done = last?.okAt && last.failedAt === null && todayInThailand(last.okAt) === today;
  if (done) return;
  try {
    const file = await backup(databaseUrl(), PREFIX, folder);
    await removeOld(folder);
    if (remote) await copyAway(file, remote);
    await reportHealth(db, 'backup', now);
  } catch (error) {
    await reportHealth(db, 'backup', now, error);
    if (lineReady())
      await sendOnce(
        db,
        `backup:${today}`,
        now,
        'สำรองข้อมูลวันนี้ไม่สำเร็จ ระบบจะลองใหม่ทุกชั่วโมง ถ้ายังขึ้นเตือนในแดชบอร์ดพรุ่งนี้ให้ตามคนดูแลระบบ',
      );
    throw error;
  }
}
