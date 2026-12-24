import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { type ErasedEntry, erasedListSchema } from '@rkn/shared';

/**
 * รายการที่ลบข้อมูลไปแล้ว อยู่ข้างไฟล์สำรอง ไม่ได้อยู่แค่ในฐานข้อมูล
 * เพราะกู้ไฟล์สำรองเก่าแล้วฐานข้อมูลจะไม่รู้ว่าเคยลบใครหลังจากนั้น
 */
export const ERASED_LIST = 'erased-list.json';

/** ไม่มีไฟล์คืน null ส่วนไฟล์ที่อ่านไม่ออกต้องหยุด ถือว่าว่างไม่ได้ เพราะคนที่ลบแล้วจะกลับมา */
export async function readErasedList(folder: string): Promise<ErasedEntry[] | null> {
  const file = join(folder, ERASED_LIST);
  const text = await readFile(file, 'utf8').catch((error) => {
    if (error.code === 'ENOENT') return null;
    throw error;
  });
  if (text === null) return null;
  try {
    return erasedListSchema.parse(JSON.parse(text)).entries;
  } catch (cause) {
    throw new Error(`รายการลบข้อมูลลูกค้าเสีย อ่านไม่ได้: ${file}`, { cause });
  }
}

/** เขียนไฟล์ใหม่ให้เสร็จก่อนแล้วค่อยสลับ ไฟดับกลางทางไฟล์เดิมยังอยู่ */
export async function writeErasedList(folder: string, entries: ErasedEntry[]) {
  await mkdir(folder, { recursive: true });
  const file = join(folder, ERASED_LIST);
  const part = `${file}.part`;
  try {
    await writeFile(part, `${JSON.stringify({ version: 1, entries }, null, 1)}\n`, {
      mode: 0o600,
      flush: true,
    });
    await rename(part, file);
  } finally {
    await rm(part, { force: true });
  }
}
