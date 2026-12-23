import {
  type BookingView,
  baht,
  describeStay,
  refundOwed,
  shortDate,
  type TodayView,
} from '@rkn/shared';
import type { Context } from './context.ts';
import { getDb, loadSettings } from './db.ts';
import { cleanUp } from './files.ts';
import { lineReady, sendOnce, tryEach } from './line.ts';
import { getToday } from './today.ts';

/** ชั่วโมงตามเวลาไทย ไทยไม่มีการปรับเวลาตามฤดู */
const hourInThailand = (now: number) => new Date(now + 7 * 3_600_000).getUTCHours();

/** สรุปเช้า ไม่มีอะไรต้องรู้ก็ไม่ส่ง และไม่ใส่เบอร์ลูกค้าลงไปใน LINE */
export function morningText(t: TodayView): string | null {
  const collect = (b: BookingView) => (b.balance > 0 ? ` เก็บ ${baht(b.balance)}` : '');
  const lines = [
    ...t.arriving.map((b) => `เข้าวันนี้: ${b.guestName} ${describeStay(b)}${collect(b)}`),
    ...t.leaving.map((b) => `ออกวันนี้: ${b.guestName}${collect(b)}`),
    ...t.tomorrow.map((b) => `เข้าพรุ่งนี้: ${b.guestName} ${describeStay(b)}`),
    // แนบสลิปแล้ววันถูกกันไว้ไม่มีกำหนด ลืมตรวจจะเสียวันนั้นไปเปล่า ๆ
    ...t.waiting
      .filter((b) => b.status === 'pending_review')
      .map((b) => `สลิปรอตรวจ: ${b.guestName} มัดจำ ${baht(b.deposit)}`),
    ...t.overdue.map((b) => `เลยวันเข้าพัก ยังไม่ได้กด: ${b.guestName}`),
    ...t.refunds.map((b) => `ต้องคืนเงิน: ${b.guestName} ${baht(refundOwed(b))}`),
    ...(t.missingBill ? ['ยังไม่ได้ลงค่าไฟเกิน 1 เดือน'] : []),
  ];
  return lines.length > 0 ? [`เรือนเข็มน้ำ ${shortDate(t.date)}`, ...lines].join('\n') : null;
}

/** งานตามเวลา เรียกทุกนาที */
export async function runJobs(now: number) {
  const db = getDb();
  if (!lineReady()) return;
  const settings = await loadSettings(db);
  const ctx: Context = { db, user: 'system', now };
  const hour = hourInThailand(now);
  const morning = settings.notifyMorning && hour >= 7 && hour < 11;
  if (!morning && !settings.notifyHold) return;
  const today = await getToday(ctx);
  const messages: { key: string; text: string }[] = [];
  const summary = morning && morningText(today);
  if (summary) messages.push({ key: `morning:${today.date}`, text: summary });
  if (settings.notifyHold)
    for (const b of today.waiting) {
      const left = b.holdExpiresAt === null ? Number.POSITIVE_INFINITY : b.holdExpiresAt - now;
      if (left > 30 * 60_000) continue;
      messages.push({
        key: `hold:${b.id}:${b.holdExpiresAt}`,
        text: `ใกล้หมดเวลาโอน: ${b.guestName} มัดจำ ${baht(b.deposit)} เหลือ ${Math.ceil(left / 60_000)} นาที\nถ้าโอนแล้วให้กดรับมัดจำ ไม่อย่างนั้นวันจะกลับมาว่าง`,
      });
    }
  // สรุปเช้าส่งไม่ผ่าน เตือนใกล้หมดเวลาต้องยังไปถึง
  await tryEach(messages, ({ key, text }) => sendOnce(db, key, now, text));
}

const quietly = (job: Promise<unknown>) =>
  job.catch((error) => console.error('งานตามเวลาไม่สำเร็จ', error));

export function startJobs() {
  void quietly(cleanUp(getDb(), Date.now()));
  setInterval(() => void quietly(runJobs(Date.now())), 60_000);
  setInterval(() => void quietly(cleanUp(getDb(), Date.now())), 3_600_000);
}
