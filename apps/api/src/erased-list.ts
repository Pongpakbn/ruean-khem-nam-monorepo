import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { backupFolder } from '@rkn/db/backup-files';
import { ERASED_LIST, readErasedList, writeErasedList } from '@rkn/db/erased-list';
import { describeError } from '@rkn/db/errors';
import { activityLog } from '@rkn/db/schema';
import { type ErasedEntry, erasedEntrySchema, mergeErased } from '@rkn/shared';
import { and, sql } from 'drizzle-orm';
import type { Db } from './db.ts';
import { eraseAgain } from './erase-again.ts';
import { reportHealth } from './health.ts';
import { AppError } from './http.ts';
import { rclone } from './rclone.ts';

/** ทุกการลบจดไว้ในประวัติด้วย ไฟล์หายหรือเขียนไม่ทันจึงสร้างใหม่จากตรงนี้ได้ */
export async function loggedErasures(db: Pick<Db, 'select'>): Promise<ErasedEntry[]> {
  const rows = await db
    .select({ at: activityLog.at, action: activityLog.action, detail: activityLog.detail })
    .from(activityLog)
    .where(
      and(
        sql`${activityLog.action} in ('erase_customer', 'clear_text')`,
        sql`${activityLog.detail} ->> 'key' is not null`,
      ),
    );
  return rows.map(({ at, action, detail: { key, ...detail } }) =>
    erasedEntrySchema.parse({ key, at, action, detail }),
  );
}

/** ทำทีละงาน สองงานอ่านไฟล์เดียวกันแล้วเขียนทับกัน รายการของอีกงานจะหาย */
function queue() {
  let last: Promise<unknown> = Promise.resolve();
  return <T>(work: () => Promise<T>): Promise<T> => {
    const next = last.then(work);
    last = next.catch(() => {});
    return next;
  };
}
const inTurn = queue();
/** แยกคิวจากไฟล์ในเครื่อง เน็ตช้าแล้วคนที่กดลบจะได้ไม่ต้องรอ */
const sendInTurn = queue();

async function save(db: Db, folder: string) {
  const saved = (await readErasedList(folder)) ?? [];
  // จดลงไฟล์หลังลบสำเร็จเสมอ มีในไฟล์แต่ไม่มีในฐานข้อมูลจึงแปลว่าฐานข้อมูลถูกกู้มาจากก่อนลบ
  const logged = await loggedErasures(db);
  try {
    await eraseAgain(db, saved, logged);
  } catch (error) {
    throw problem(
      'ฐานข้อมูลนี้เก่ากว่าตอนลบ และลบข้อมูลที่เคยลบไปแล้วซ้ำไม่สำเร็จ ระบบจะลองใหม่ทุกชั่วโมง ให้คนดูแลระบบดู log ของเครื่อง',
      error,
    );
  }
  const all = mergeErased(saved, await loggedErasures(db));
  if (all.length > saved.length) await writeErasedList(folder, all);
}

const placeOf = (remote: string) =>
  /[:/]$/.test(remote) ? `${remote}${ERASED_LIST}` : `${remote}/${ERASED_LIST}`;

/** รายการที่เก็บไว้นอกบ้าน ยังไม่เคยส่งไปคืนรายการว่าง */
export async function fetchAway(remote: string): Promise<ErasedEntry[]> {
  const names = await rclone('lsf', remote, '--files-only', '--include', ERASED_LIST).catch(
    (error) => {
      // rclone ใช้รหัส 3 เมื่อยังไม่มีโฟลเดอร์ปลายทาง
      if (error.code === 3) return '';
      throw error;
    },
  );
  if (!names.split('\n').includes(ERASED_LIST)) return [];
  const temp = await mkdtemp(join(tmpdir(), 'rkn-erased-'));
  try {
    await rclone('copyto', placeOf(remote), join(temp, ERASED_LIST));
    return (await readErasedList(temp)) ?? [];
  } finally {
    await rm(temp, { recursive: true, force: true });
  }
}

/** เครื่องใหม่มีรายการน้อยกว่าของนอกบ้าน ต้องรวมกันก่อน ส่งทับไปเลยรายการเดิมจะหาย คืน true ถ้าในเครื่องได้รายการเพิ่ม */
async function addToFile(folder: string, away: ErasedEntry[]): Promise<boolean> {
  const saved = (await readErasedList(folder)) ?? [];
  const all = mergeErased(saved, away);
  if (all.length === saved.length) return false;
  await writeErasedList(folder, all);
  return true;
}

/**
 * ให้ไฟล์ในเครื่องกับของนอกบ้านตรงกัน ดูของจริงทั้งสองที่ทุกครั้ง ไม่จำว่าเคยส่งแล้ว
 * เพราะไฟดับระหว่างส่ง หรือกู้ตอนดึงของนอกบ้านไม่ได้ จะไม่มีใครรู้ว่ายังไม่ตรง
 */
export const sendErasedList = (db: Db, remote: string) =>
  sendInTurn(async () => {
    const folder = backupFolder();
    const away = await fetchAway(remote);
    const grew = await inTurn(() => addToFile(folder, away));
    const all = (await readErasedList(folder)) ?? [];
    if (all.length > away.length)
      await rclone('copyto', join(folder, ERASED_LIST), placeOf(remote));
    // ของนอกบ้านมีรายการที่ฐานข้อมูลนี้ยังไม่ได้ลบ
    if (grew) await inTurn(() => save(db, folder));
  });

/** ข้อความบนแดชบอร์ด รายละเอียดจริงอยู่ใน log ของเครื่อง */
function problem(message: string, error: unknown) {
  console.error(message, describeError(error));
  return new AppError('not_allowed', message);
}

/**
 * ให้ไฟล์ในเครื่องและนอกบ้านตรงกับที่ลบไปแล้ว และลบซ้ำถ้าฐานข้อมูลถูกกู้มาจากก่อนลบ เรียกหลังลบ ตอนเปิดระบบ และทุกชั่วโมง
 * ไม่สำเร็จจะขึ้นเตือนบนแดชบอร์ดจนกว่าจะสำเร็จ listed เป็น false คือยังไม่ได้จดลงไฟล์ในเครื่อง
 * sent คืองานส่งไปนอกบ้าน ใช้เวลานานจึงไม่ให้คนที่กดลบต้องรอ
 */
export async function syncErasedList(
  db: Db,
  now: number,
): Promise<{ listed: boolean; sent: Promise<void> }> {
  const folder = backupFolder();
  try {
    await inTurn(() => save(db, folder));
  } catch (error) {
    const message = `ใช้ไฟล์ ${ERASED_LIST} ในโฟลเดอร์สำรองไม่ได้ ถ้าไฟล์เสีย ให้ย้ายไฟล์นี้ออกไปเก็บไว้ที่อื่น ระบบจะสร้างใหม่จากฐานข้อมูลใน 1 ชั่วโมง`;
    await reportHealth(
      db,
      'erase',
      now,
      error instanceof AppError ? error : problem(message, error),
    );
    return { listed: false, sent: Promise.resolve() };
  }
  const remote = process.env.BACKUP_REMOTE;
  // ไม่มีใครรอ sent ถ้าจดผลไม่ได้แล้วปล่อย error หลุดไป API จะดับทั้งตัว
  const sent = (remote ? sendErasedList(db, remote) : Promise.resolve())
    .then(
      () => reportHealth(db, 'erase', now),
      (error) =>
        reportHealth(
          db,
          'erase',
          now,
          problem('จดรายการลบในเครื่องแล้ว แต่ตรวจหรือส่งไปเก็บนอกบ้านไม่ได้ ระบบจะลองใหม่ทุกชั่วโมง', error),
        ),
    )
    .catch((error) => console.error('จดผลการส่งรายการลบไม่ได้', describeError(error)));
  return { listed: true, sent };
}
