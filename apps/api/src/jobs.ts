import { backupFolder, removeOldBefore } from '@rkn/db/backup-files';
import { describeError } from '@rkn/db/errors';
import {
  addDays,
  type BookingView,
  baht,
  type CalendarNight,
  describeStay,
  hourInThailand,
  isFirstWebHold,
  nightsOf,
  refundOwed,
  reviewOverdue,
  reviewUrgent,
  STATUS_LABEL,
  shortDate,
  TIME_ZONE,
  type TodayView,
} from '@rkn/shared';
import { adminCalendar } from './calendar.ts';
import type { Context } from './context.ts';
import { backupDaily } from './daily-backup.ts';
import { getDb, loadSettings } from './db.ts';
import { syncErasedList } from './erased-list.ts';
import { cleanUp } from './files.ts';
import { lineReady, sendOnce, tryEach } from './line.ts';
import { getToday } from './today.ts';

/** สรุปเช้า ไม่มีอะไรต้องรู้ก็ไม่ส่ง และไม่ใส่เบอร์ลูกค้าลงไปใน LINE */
export function morningText(t: TodayView, now: number): string | null {
  const collect = (b: BookingView) => (b.balance > 0 ? ` เก็บ ${baht(b.balance)}` : '');
  const lines = [
    ...t.arriving.map((b) => `เข้าวันนี้: ${b.guestName} ${describeStay(b)}${collect(b)}`),
    ...t.leaving.map((b) => `ออกวันนี้: ${b.guestName}${collect(b)}`),
    ...t.tomorrow.map((b) => `เข้าพรุ่งนี้: ${b.guestName} ${describeStay(b)}`),
    // แนบสลิปแล้ววันถูกกันไว้ไม่มีกำหนด ลืมตรวจจะเสียวันนั้นไปเปล่า ๆ
    ...t.waiting
      .filter((b) => b.status === 'pending_review')
      .map(
        (b) =>
          `สลิปรอตรวจ${b.slipAt !== null && reviewUrgent(b, now) ? ' (ด่วน)' : ''}: ${b.guestName} มัดจำ ${baht(b.deposit)}`,
      ),
    ...t.slipBooked.map(
      (b) =>
        `เช็กเงินเข้า${reviewUrgent(b, now) ? ' (ด่วน)' : ''}: ${b.guestName} มัดจำ ${baht(b.deposit)}`,
    ),
    ...t.lateSlips.map((b) => `แนบสลิปช้า วันหลุดไปแล้ว: ${b.guestName}`),
    ...t.lapsed.map((b) => `เลยเวลาโอน เช็กว่าเงินเข้าหรือยัง: ${b.guestName} มัดจำ ${baht(b.deposit)}`),
    ...t.overdue.map((b) => `เลยวันเข้าพัก ยังไม่ได้กด: ${b.guestName}`),
    ...t.refunds.map((b) => `ต้องคืนเงิน: ${b.guestName} ${baht(refundOwed(b))}`),
    ...(t.missingBill ? ['ยังไม่ได้ลงค่าไฟเกิน 1 เดือน'] : []),
  ];
  return lines.length > 0 ? [`เรือนเข็มน้ำ ${shortDate(t.date)}`, ...lines].join('\n') : null;
}

/** ดูล่วงหน้ากี่คืนในข้อความตอนเย็น */
const EVENING_NIGHTS = 14;

/** ทีละคืนว่าใครจองหรือว่าง ไว้รับสายตอนเปิดหลังบ้านไม่ได้ ไม่ใส่เบอร์ลูกค้า */
export function eveningText(today: string, taken: CalendarNight[]): string {
  const byNight = new Map(taken.map((n) => [n.night, n]));
  const lines = nightsOf(today, addDays(today, EVENING_NIGHTS)).map((night) => {
    const n = byNight.get(night);
    if (!n) return `${shortDate(night)}: ว่าง`;
    if (!n.bookingId) return `${shortDate(night)}: ปิด ${n.closedReason ?? ''}`.trim();
    const status = n.status?.startsWith('pending') ? ` (${STATUS_LABEL[n.status]})` : '';
    return `${shortDate(night)}: ${n.guestName}${status}`;
  });
  return [`คืนที่จองแล้ว ${EVENING_NIGHTS} คืนข้างหน้า`, ...lines].join('\n');
}

interface Message {
  key: string;
  text: string;
}

function holdMessages(t: TodayView, now: number): Message[] {
  return t.waiting.flatMap((b) => {
    // ลูกค้าเพิ่งกดจองบนเว็บและกำลังโอนอยู่ ที่บ้านยังไม่ต้องทำอะไร
    if (b.holdExpiresAt === null || isFirstWebHold(b)) return [];
    const left = b.holdExpiresAt - now;
    if (left > 30 * 60_000) return [];
    return {
      key: `hold:${b.id}:${b.holdExpiresAt}`,
      text: `ใกล้หมดเวลาโอน: ${b.guestName} มัดจำ ${baht(b.deposit)} เหลือ ${Math.ceil(left / 60_000)} นาที\nถ้าโอนแล้วให้กดรับมัดจำ ไม่อย่างนั้นวันจะกลับมาว่าง`,
    };
  });
}

/** สลิปที่ลูกค้าแนบเองบนเว็บ ที่บ้านไม่ได้คุยกับลูกค้ามาก่อน จึงต้องบอกทันทีและตามถ้าลืม */
function slipMessages(t: TodayView, now: number): Message[] {
  const time = (at: number) =>
    new Intl.DateTimeFormat('th-TH', { timeStyle: 'short', timeZone: TIME_ZONE }).format(at);
  const about = (b: BookingView, at: number) =>
    `${b.guestName} เข้าพัก ${shortDate(b.checkIn)} มัดจำ ${baht(b.deposit)} แนบเมื่อ ${time(at)}`;
  const waiting = t.waiting.filter((b) => b.status === 'pending_review');
  return [
    ...t.slipBooked.flatMap((b) => {
      if (b.source !== 'web' || b.status !== 'confirmed' || b.slipAt === null) return [];
      return {
        key: `slip:${b.id}:${b.slipAt}`,
        text: `จองจากเว็บสำเร็จ: ${about(b, b.slipAt)}\nระบบยืนยันจาก QR สลิป ยังไม่รู้ว่าเงินเข้าจริง เทียบกับ LINE ธนาคาร แล้วกดเงินเข้าแล้ว หรือแจ้งปัญหาสลิป ในหลังบ้าน`,
      };
    }),
    ...[...waiting, ...t.lateSlips].flatMap((b) => {
      if (b.source !== 'web' || b.slipAt === null) return [];
      const late = b.status === 'expired';
      return {
        key: `slip:${b.id}:${b.slipAt}`,
        text: late
          ? `แนบสลิปช้า วันเดิมหลุดไปแล้ว: ${about(b, b.slipAt)}\nถ้าเงินเข้าจริง โทรหาลูกค้าเพื่อย้ายวันหรือคืนเงิน`
          : `มีสลิปเข้า: ${about(b, b.slipAt)}\nเทียบกับเงินเข้าใน LINE ธนาคาร แล้วกดรับมัดจำในหลังบ้าน`,
      };
    }),
    ...waiting
      .filter((b) => reviewOverdue(b, now))
      .map((b) => ({
        key: `review:${b.id}:${b.slipAt}`,
        text: `สลิปค้างตรวจเกิน 24 ชม.: ${b.guestName} เข้าพัก ${shortDate(b.checkIn)}`,
      })),
    ...(t.webFull
      ? [
          {
            key: `webfull:${t.date}`,
            text: 'การจองบนเว็บที่ยังไม่จบเต็มเพดานแล้ว เว็บหยุดรับจองจนกว่าจะตรวจสลิปที่ค้างอยู่',
          },
        ]
      : []),
  ];
}

/** งานตามเวลา เรียกทุกนาที */
export async function runJobs(now: number) {
  const db = getDb();
  if (!lineReady()) return;
  const settings = await loadSettings(db);
  const ctx: Context = { db, user: 'system', now };
  const hour = hourInThailand(now);
  const today = await getToday(ctx);
  const messages: Message[] = [...slipMessages(today, now)];
  const summary = settings.notifyMorning && hour >= 7 && hour < 11 && morningText(today, now);
  if (summary) messages.push({ key: `morning:${today.date}`, text: summary });
  if (settings.notifyHold) messages.push(...holdMessages(today, now));
  if (settings.notifyEvening && hour >= 18 && hour < 22) {
    const range = { from: today.date, to: addDays(today.date, EVENING_NIGHTS - 1) };
    const { nights } = await adminCalendar(ctx, range);
    messages.push({ key: `evening:${today.date}`, text: eveningText(today.date, nights) });
  }
  // สรุปเช้าส่งไม่ผ่าน เตือนใกล้หมดเวลาต้องยังไปถึง
  await tryEach(messages, ({ key, text }) => sendOnce(db, key, now, text));
}

const quietly = (job: Promise<unknown>) =>
  job.catch((error) => console.error('งานตามเวลาไม่สำเร็จ', describeError(error)));

export function startJobs() {
  // ทำทั้งตอนใช้ในเครื่องและใน Docker ไฟล์ก่อนอัปเดตกับก่อนกู้มีทั้งสองที่
  const removeOldFiles = () => removeOldBefore(backupFolder(), Date.now());
  void quietly(removeOldFiles());
  void quietly(cleanUp(getDb(), Date.now()));
  void quietly(backupDaily(getDb(), Date.now()));
  setInterval(() => void quietly(runJobs(Date.now())), 60_000);
  setInterval(() => void quietly(backupDaily(getDb(), Date.now())), 3_600_000);
  setInterval(() => void quietly(removeOldFiles()), 3_600_000);
  setInterval(() => void quietly(syncErasedList(getDb(), Date.now())), 3_600_000);
  setInterval(() => void quietly(cleanUp(getDb(), Date.now())), 3_600_000);
}
