import { rename } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { backup, restore } from '@rkn/db/backup';
import { backupFolder, whileInUse } from '@rkn/db/backup-files';
import { ERASED_LIST, readErasedList, writeErasedList } from '@rkn/db/erased-list';
import { describeError, messageOf } from '@rkn/db/errors';
import { appliedMigration } from '@rkn/db/migrate';
import { type ErasedEntry, mergeErased, TIME_ZONE } from '@rkn/shared';
import { drizzle } from 'drizzle-orm/node-postgres';
import pg from 'pg';
import { type Db, WRITE_LOCK } from './db.ts';
import { eraseAgain } from './erase-again.ts';
import { fetchAway, loggedErasures } from './erased-list.ts';
import { unknownPhones } from './unknown-phone.ts';

export const WITHOUT_LIST = '--no-erased-list';

const dateTime = new Intl.DateTimeFormat('th-TH', {
  dateStyle: 'medium',
  timeStyle: 'short',
  timeZone: TIME_ZONE,
});

async function withDb<T>(url: string, work: (db: Db) => Promise<T>): Promise<T> {
  const pool = new pg.Pool({ connectionString: url, connectionTimeoutMillis: 5_000 });
  try {
    return await work(drizzle(pool));
  } finally {
    await pool.end();
  }
}

/**
 * ถือคิวเขียนไว้จนสลับฐานข้อมูลเสร็จ API ที่เปิดอยู่จะบันทึกไม่ได้และบอกคนกดว่าไม่สำเร็จ
 * ไม่อย่างนั้นการลบที่กดระหว่างกู้จะขึ้นว่าสำเร็จ แต่หายไปพร้อมฐานข้อมูลเดิม แล้วข้อมูลคนนั้นกลับมา
 */
async function withoutWrites<T>(url: string, work: () => Promise<T>): Promise<T> {
  const client = new pg.Client({ connectionString: url, connectionTimeoutMillis: 5_000 });
  // ตอนสลับ ทุกการเชื่อมต่อของฐานข้อมูลเดิมถูกตัดรวมถึงตัวนี้
  client.on('error', () => {});
  await client.connect();
  try {
    await client.query('select pg_advisory_lock($1)', [WRITE_LOCK]);
    return await work();
  } finally {
    await client.end().catch(() => {});
  }
}

/** รายการข้างไฟล์ที่กู้ (คัดลอกมาจากนอกบ้าน) และในโฟลเดอร์สำรองของเครื่องนี้ */
async function findLists(file: string, withoutList: boolean) {
  const lists: ErasedEntry[][] = [];
  const damaged: string[] = [];
  for (const folder of new Set([resolve(dirname(file)), backupFolder()]))
    try {
      const list = await readErasedList(folder);
      if (list) lists.push(list);
    } catch (error) {
      if (!withoutList) throw new Error(`${messageOf(error)}\n${howToGoOn}`);
      damaged.push(join(folder, ERASED_LIST));
    }
  return { lists, damaged };
}

const howToGoOn = `ยังไม่ได้กู้ ข้อมูลเดิมยังอยู่ครบ เพราะคนที่ขอให้ลบข้อมูลไปแล้วอาจกลับมา
เอาไฟล์ ${ERASED_LIST} จากที่เก็บนอกบ้านหรือเครื่องเดิมมาไว้ในโฟลเดอร์เดียวกับไฟล์สำรอง แล้วรันใหม่
ถ้าไม่เคยลบข้อมูลใครเลย หรือหาไฟล์นี้ไม่ได้แล้ว รันคำสั่งเดิมโดยเติม ${WITHOUT_LIST} ต่อท้าย แล้วลบคนที่เคยขอไว้ซ้ำเอง`;

/**
 * กู้ แล้วลบข้อมูลที่เคยลบไปแล้วซ้ำก่อนเปิดให้ใช้งาน ลบซ้ำไม่สำเร็จถือว่ากู้ไม่สำเร็จ ข้อมูลเดิมยังอยู่
 * คืนข้อความที่ต้องบอกคนที่กู้
 */
export const restoreBackup = (url: string, file: string, withoutList = false) =>
  whileInUse(file, async (): Promise<string[]> => {
    const { lists, damaged } = await findLists(file, withoutList);
    const notes: string[] = [];
    const remote = process.env.BACKUP_REMOTE;
    if (remote)
      try {
        // รายการในเครื่องอ่านได้แต่อาจเก่า ของนอกบ้านมีรายการที่ส่งไปทันทีที่ลบ
        const away = await fetchAway(remote);
        if (away.length > 0) lists.push(away);
      } catch (error) {
        console.error('ดึงรายการลบจากนอกบ้านไม่ได้', describeError(error));
        notes.push(
          `เตือน: ดึงรายการลบจากนอกบ้านไม่ได้ จึงใช้เฉพาะที่มีในเครื่องนี้ ซึ่งอาจเก่าหรือไม่ครบ คนที่ลบไปแล้วอาจกลับมา ดูวันที่ของรายการล่าสุดข้างล่าง แก้การต่อกับที่เก็บนอกบ้านแล้วกู้ใหม่ก่อนเปิดใช้งาน`,
        );
      }
    let entries: ErasedEntry[] = [];
    await withoutWrites(url, async () => {
      // เครื่องใหม่ที่ยังว่างไม่มีอะไรให้สำรอง
      const inUse = (await appliedMigration(url)) !== null;
      const current = inUse ? await withDb(url, loggedErasures) : [];
      if (lists.length === 0 && !withoutList) {
        if (current.length === 0) throw new Error(`ไม่พบรายการลบข้อมูลลูกค้า\n${howToGoOn}`);
        notes.push(`ไม่พบไฟล์ ${ERASED_LIST} ใช้รายการที่จดไว้ในฐานข้อมูลปัจจุบันแทน และสร้างไฟล์ให้ใหม่แล้ว`);
      }
      entries = mergeErased(...lists, current);

      // เลือกไฟล์ผิดยังกลับมาได้
      if (inUse) notes.push(`สำรองข้อมูลปัจจุบันไว้ก่อน: ${await backup(url, 'before-restore')}`);
      await restore(url, file, (draft) =>
        withDb(draft, async (db) => {
          const logged = await loggedErasures(db);
          const known = new Set(entries.map((e) => e.key));
          if (!withoutList && logged.some((e) => !known.has(e.key)))
            throw new Error(
              `รายการลบข้อมูลลูกค้าไม่ครบ ไฟล์สำรองมีรายการที่ ${ERASED_LIST} ไม่มี\n${howToGoOn}`,
            );
          const { erased, notFound } = await eraseAgain(db, entries, logged);
          notes.push(`ลบข้อมูลที่เคยลบไปแล้วซ้ำ ${erased} รายการ`);
          if (notFound > 0)
            notes.push(`อีก ${notFound} รายการไม่พบในไฟล์นี้ จึงไม่มีอะไรให้ลบ มักเป็นรายการที่เพิ่งมีหลังวันที่สำรอง`);
          const unknown = await unknownPhones(db);
          if (unknown) notes.push(unknown.message);
          entries = mergeErased(entries, logged);
          const latest = entries.at(-1);
          notes.push(
            latest
              ? `รายการลบล่าสุดที่มีคือ ${dateTime.format(latest.at)} ถ้าเคยลบใครหรือล้างข้อความหลังจากนั้น ต้องลบซ้ำเอง`
              : 'ไม่มีรายการลบเลย ถ้าเคยลบใคร ต้องลบซ้ำเอง',
          );
        }),
      );
    });
    for (const path of damaged) {
      const aside = `${path}.damaged-${Date.now()}`;
      await rename(path, aside);
      notes.push(`ไฟล์รายการที่เสียย้ายไปที่ ${aside}`);
    }
    if (withoutList) notes.push('กู้โดยไม่มีรายการลบที่ครบ ถ้าเคยมีคนขอให้ลบข้อมูล ให้ลบซ้ำในหลังบ้านก่อนเปิดใช้งาน');
    // อ่านใหม่ก่อนเขียน API ที่เปิดอยู่อาจจดเพิ่มหลังสลับเสร็จ
    const folder = backupFolder();
    entries = mergeErased(entries, (await readErasedList(folder)) ?? []);
    if (entries.length > 0) await writeErasedList(folder, entries);
    return notes;
  });
