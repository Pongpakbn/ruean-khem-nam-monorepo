import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { createWriteStream } from 'node:fs';
import { mkdir, open, rename, rm } from 'node:fs/promises';
import { finished } from 'node:stream/promises';

/** รันคำสั่งของ PostgreSQL ใน Docker จึงไม่ต้องลงโปรแกรมเพิ่ม และเวอร์ชันตรงกับฐานข้อมูลเสมอ */
const inDatabase = (command: string[], stdio: ['ignore' | number, 'pipe' | 'inherit', 'inherit']) =>
  spawn('docker', ['compose', 'exec', '-T', 'db', ...command, '-U', 'rkn', '-d', 'rkn'], { stdio });

/** สำรองทั้งฐานข้อมูลเป็นไฟล์เดียว ถ้าไม่สำเร็จจะไม่มีไฟล์ค้างให้เข้าใจผิด */
export async function backup(prefix = 'rkn'): Promise<string> {
  await mkdir('backups', { recursive: true });
  const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-');
  const file = `backups/${prefix}-${stamp}.dump`;
  const part = `${file}.part`;
  const child = inDatabase(['pg_dump', '-Fc'], ['ignore', 'pipe', 'inherit']);
  // ในไฟล์มีชื่อและเบอร์ลูกค้า ให้เปิดได้เฉพาะเจ้าของเครื่อง
  const out = createWriteStream(part, { mode: 0o600 });
  child.stdout?.pipe(out);
  const [[code]] = await Promise.all([once(child, 'close'), finished(out)]);
  if (code !== 0) {
    await rm(part, { force: true });
    throw new Error('สำรองไม่สำเร็จ');
  }
  await rename(part, file);
  return file;
}

/** แทนข้อมูลทั้งหมดด้วยไฟล์สำรอง ผิดตรงไหนถอยทั้งหมด ข้อมูลเดิมยังอยู่ */
export async function restore(file: string) {
  const input = await open(file);
  try {
    const child = inDatabase(
      ['pg_restore', '--clean', '--if-exists', '--single-transaction', '--exit-on-error'],
      [input.fd, 'inherit', 'inherit'],
    );
    const [code] = await once(child, 'close');
    if (code !== 0) throw new Error('กู้ไม่สำเร็จ ข้อมูลเดิมยังอยู่ครบ');
  } finally {
    await input.close();
  }
}
