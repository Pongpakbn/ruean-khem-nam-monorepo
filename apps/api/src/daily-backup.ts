import { readdir } from 'node:fs/promises';
import { backup } from '@rkn/db/backup';
import { backupFolder, removeUnused } from '@rkn/db/backup-files';
import { describeError } from '@rkn/db/errors';
import { systemHealth } from '@rkn/db/schema';
import { databaseUrl } from '@rkn/db/url';
import { todayInThailand } from '@rkn/shared';
import { eq } from 'drizzle-orm';
import type { Db } from './db.ts';
import { sendErasedList } from './erased-list.ts';
import { reportHealth } from './health.ts';
import { AppError } from './http.ts';
import { lineReady, sendOnce } from './line.ts';
import { rclone } from './rclone.ts';

const PREFIX = 'daily';
/** ชื่อเต็มที่ระบบตั้งเท่านั้น ป้าย .in-use ตอนกู้ขึ้นต้นเหมือนกัน นับด้วยแล้วไฟล์จริงของวันนั้นจะหาย */
const DAILY = /^daily-\d{4}-\d\d-\d\d-\d\d-\d\d-\d\d\.sql\.gz$/;
/** ไฟล์ในเครื่องเก็บไว้กี่วันล่าสุด */
const KEEP_DAYS = 14;
/** ความยาวของ daily-2026-12-24 ที่ขึ้นต้นชื่อไฟล์ */
const DAY_LENGTH = `${PREFIX}-2026-12-24`.length;
/** ไฟล์นอกบ้านเก็บไว้กี่วัน ในไฟล์มีสลิปที่ระบบลบไปแล้ว จึงไม่เก็บตลอดไป */
const KEEP_REMOTE = '90d';
/** ชื่อเต็มแบบเดียวกับ DAILY เขียนตามแบบของ rclone เครื่องหมาย / ข้างหน้าคือเฉพาะโฟลเดอร์ปลายทาง */
const DAILY_REMOTE = String.raw`/{{daily-\d\d\d\d-\d\d-\d\d-\d\d-\d\d-\d\d\.sql\.gz}}`;

/** เก็บไฟล์ล่าสุดของแต่ละวัน วันที่ส่งออกนอกบ้านไม่ได้จะมีไฟล์ใหม่ทุกชั่วโมง นับเป็นไฟล์แล้วของวันก่อนจะหาย */
async function removeOld(folder: string, now: number) {
  const files = (await readdir(folder)).filter((f) => DAILY.test(f)).sort();
  const lastOfDay = new Map(files.map((f) => [f.slice(0, DAY_LENGTH), f]));
  const keep = new Set([...lastOfDay.values()].slice(-KEEP_DAYS));
  await removeUnused(
    folder,
    files.filter((f) => !keep.has(f)),
    now,
  );
}

/**
 * หน้านโยบายบอกว่าลบเมื่อครบ 90 วัน Google Drive ปกติย้ายลงถังขยะและเก็บต่ออีก 30 วัน จึงต้องสั่งลบถาวร
 * ตัวเลือกนี้มีผลผ่าน crypt ด้วย และที่เก็บยี่ห้ออื่นไม่สนใจ
 */
const removeOldAway = (remote: string) =>
  rclone(
    'delete',
    remote,
    ...['--include', DAILY_REMOTE],
    ...['--max-depth', '1'],
    ...['--min-age', KEEP_REMOTE],
    '--drive-use-trash=false',
  );

/** ส่งไปเก็บนอกบ้านด้วย rclone ปลายทางต้องเป็นแบบเข้ารหัส (crypt) เพราะในไฟล์มีชื่อและเบอร์ลูกค้า */
async function copyAway(db: Db, file: string, remote: string) {
  try {
    await rclone('copy', file, remote);
    // เครื่องพังแล้วกู้บนเครื่องใหม่ ต้องรู้ว่าเคยลบใครไปแล้ว
    await sendErasedList(db, remote);
    await removeOldAway(remote);
  } catch (error) {
    console.error('ส่งไฟล์สำรองออกนอกบ้านไม่ได้', describeError(error));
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
    await removeOld(folder, now);
    if (remote) await copyAway(db, file, remote);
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
