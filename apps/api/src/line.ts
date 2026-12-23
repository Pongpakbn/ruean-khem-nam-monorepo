import { notices } from '@rkn/db/schema';
import { eq } from 'drizzle-orm';
import type { Db } from './db.ts';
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

export async function sendLine(text: string) {
  const { token, to } = config();
  if (!lineReady()) throw new AppError('not_allowed', 'ยังไม่ได้ต่อ LINE');
  for (const receiver of to) {
    const res = await fetch('https://api.line.me/v2/bot/message/push', {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
      body: JSON.stringify({ to: receiver, messages: [{ type: 'text', text }] }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) {
      console.error('ส่ง LINE ไม่ได้', res.status, await res.text().catch(() => ''));
      throw new AppError('not_allowed', `LINE ไม่รับข้อความ (${res.status}) เช็กรหัสใน .env`);
    }
  }
}

/** ส่งข้อความเรื่องนี้ครั้งเดียว ถ้าส่งไม่สำเร็จจะลองใหม่รอบหน้า */
export async function sendOnce(db: Db, key: string, now: number, text: string) {
  const claimed = await db
    .insert(notices)
    .values({ key, at: now })
    .onConflictDoNothing()
    .returning({ key: notices.key });
  if (claimed.length === 0) return;
  try {
    await sendLine(text);
  } catch (error) {
    await db.delete(notices).where(eq(notices.key, key));
    throw error;
  }
}
