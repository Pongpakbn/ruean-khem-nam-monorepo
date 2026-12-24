import { notices } from '@rkn/db/schema';
import { eq } from 'drizzle-orm';
import type { Db } from './db.ts';
import { reportHealth } from './health.ts';
import { AppError } from './http.ts';

/** รหัสอยู่ใน .env เท่านั้น ไม่เก็บในฐานข้อมูลและไม่ส่งไปที่หน้าจอ */
const config = () => ({
  token: process.env.LINE_CHANNEL_ACCESS_TOKEN ?? '',
  to: (process.env.LINE_TO ?? '')
    .split(',')
    .map((v) => v.trim())
    .filter(Boolean),
});

export const lineReady = (): boolean => {
  const { token, to } = config();
  return !!token && to.length > 0;
};

const API = 'https://api.line.me/v2/bot/message';

/** ส่งแล้วจดผลไว้ ส่งไม่ได้จะขึ้นเตือนบนแดชบอร์ดจนกว่าจะส่งผ่าน */
async function push(db: Db, receiver: string, text: string) {
  try {
    await send(receiver, text);
  } catch (error) {
    await reportHealth(db, 'line', Date.now(), error);
    throw error;
  }
  await reportHealth(db, 'line', Date.now());
}

async function send(receiver: string, text: string) {
  const res = await fetch(`${API}/push`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${config().token}` },
    body: JSON.stringify({ to: receiver, messages: [{ type: 'text', text }] }),
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) {
    console.error('ส่ง LINE ไม่ได้', res.status, await res.text().catch(() => ''));
    const hint = res.status === 429 ? 'โควตาข้อความของเดือนนี้อาจหมด' : 'เช็กรหัสใน .env';
    throw new AppError('not_allowed', `LINE ไม่รับข้อความ (${res.status}) ${hint}`);
  }
}

/** โควตาข้อความของเดือนนี้ นับแยกตามจำนวนคนรับ อ่านไม่ได้หรือไม่จำกัดคืน null */
export async function lineQuota(): Promise<{ limit: number; used: number } | null> {
  if (!lineReady()) return null;
  const read = async <T>(path: string): Promise<T> => {
    const res = await fetch(`${API}/quota${path}`, {
      headers: { authorization: `Bearer ${config().token}` },
      signal: AbortSignal.timeout(5_000),
    });
    if (!res.ok) throw new Error(`LINE quota ${res.status}`);
    return (await res.json()) as T;
  };
  try {
    const [quota, consumption] = await Promise.all([
      read<{ type: string; value?: number }>(''),
      read<{ totalUsage: number }>('/consumption'),
    ]);
    return quota.value === undefined ? null : { limit: quota.value, used: consumption.totalUsage };
  } catch (error) {
    console.error('อ่านโควตา LINE ไม่ได้', error);
    return null;
  }
}

/** ทำกับทุกตัวแม้บางตัวพลาด แล้วค่อยแจ้งข้อผิดพลาดแรก */
export async function tryEach<T>(list: readonly T[], run: (item: T) => Promise<void>) {
  const errors: unknown[] = [];
  for (const item of list) await run(item).catch((error) => errors.push(error));
  if (errors.length > 0) throw errors[0];
}

export async function sendLine(db: Db, text: string) {
  if (!lineReady()) throw new AppError('not_allowed', 'ยังไม่ได้ต่อ LINE');
  await tryEach(config().to, (receiver) => push(db, receiver, text));
}

/**
 * ส่งข้อความเรื่องนี้ให้ผู้รับแต่ละคนครั้งเดียว คนที่ส่งไม่สำเร็จจะลองใหม่รอบหน้า
 * ต้องจดแยกทีละคน ถ้าจดรวมกัน คนที่ได้รับแล้วจะได้ซ้ำทุกนาทีตราบที่อีกคนยังส่งไม่ผ่าน
 */
export const sendOnce = (db: Db, key: string, now: number, text: string) =>
  tryEach(config().to, (receiver) => sendOnceTo(db, receiver, `${key}:${receiver}`, now, text));

async function sendOnceTo(db: Db, receiver: string, key: string, now: number, text: string) {
  const claimed = await db
    .insert(notices)
    .values({ key, at: now })
    .onConflictDoNothing()
    .returning({ key: notices.key });
  if (claimed.length === 0) return;
  try {
    await push(db, receiver, text);
  } catch (error) {
    await db.delete(notices).where(eq(notices.key, key));
    throw error;
  }
}
