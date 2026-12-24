import { readdir, rm, stat, writeFile } from 'node:fs/promises';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('../../..', import.meta.url));

/** ที่เก็บไฟล์สำรอง คิดจากโฟลเดอร์โปรเจกต์เสมอ เพราะ pnpm dev รัน API จากโฟลเดอร์อื่น */
export const backupFolder = () => resolve(ROOT, process.env.BACKUP_DIR || 'backups');

const DAY = 86_400_000;
/** ไฟล์ที่ระบบสำรองเองก่อนอัปเดตและก่อนกู้ เก็บไว้ถอยกลับ ในไฟล์มีข้อมูลลูกค้าจึงไม่เก็บตลอดไป */
const KEEP_BEFORE = 14 * DAY;
const BEFORE = /^before-(?:update|restore)-(\d{4}-\d\d-\d\d)-(\d\d)-(\d\d)-(\d\d)\.sql\.gz$/;

const IN_USE = '.in-use';
/** กู้ค้างไว้แล้วเครื่องดับ ป้ายจะไม่ถูกเอาออก เกินวันแล้วถือว่าไม่ได้ใช้ */
const IN_USE_MAX = DAY;

/** ติดป้ายไว้ข้างไฟล์ระหว่างกู้ API ที่เปิดอยู่จะได้ไม่ลบไฟล์นี้ */
export async function whileInUse<T>(file: string, work: () => Promise<T>): Promise<T> {
  const label = join(dirname(file), basename(file) + IN_USE);
  // ติดป้ายไม่ได้แปลว่าโฟลเดอร์นี้เขียนไม่ได้ เช่น USB ที่ล็อกไว้ ไฟล์จึงถูกลบไม่ได้อยู่แล้ว
  await writeFile(label, '').catch(() => {});
  try {
    return await work();
  } finally {
    await rm(label, { force: true });
  }
}

const inUse = (file: string, now: number) =>
  stat(file + IN_USE).then(
    (label) => now - label.mtimeMs < IN_USE_MAX,
    () => false,
  );

/** ลบไฟล์ที่ไม่ได้ใช้กู้อยู่ พร้อมป้ายที่ค้างอยู่ คืนชื่อที่ลบ */
export async function removeUnused(folder: string, names: string[], now: number) {
  const removed: string[] = [];
  for (const name of names) {
    const file = join(folder, name);
    if (await inUse(file, now)) continue;
    await rm(file);
    await rm(file + IN_USE, { force: true });
    removed.push(name);
  }
  return removed;
}

/** ลบเฉพาะไฟล์ก่อนอัปเดตและก่อนกู้ที่เก่ากว่า 14 วัน ดูอายุจากชื่อ เพราะคัดลอกไฟล์แล้ววันที่ของไฟล์เปลี่ยน */
export async function removeOldBefore(folder: string, now: number): Promise<string[]> {
  const entries = await readdir(folder, { withFileTypes: true }).catch((error) => {
    if (error.code === 'ENOENT') return [];
    throw error;
  });
  const old = entries.filter(({ name }) => {
    const [, date, hour, minute, second] = BEFORE.exec(name) ?? [];
    // ชื่อที่ไม่ใช่วันเวลาจริงได้ NaN ซึ่งเทียบแล้วไม่เข้าเงื่อนไข จึงไม่ถูกลบ
    const age = now - Date.parse(`${date}T${hour}:${minute}:${second}Z`);
    return age > KEEP_BEFORE;
  });
  return removeUnused(
    folder,
    old.filter((e) => e.isFile()).map((e) => e.name),
    now,
  );
}
