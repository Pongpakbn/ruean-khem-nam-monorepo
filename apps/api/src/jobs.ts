import { backupFolder, removeOldBefore } from '@rkn/db/backup-files';
import { describeError } from '@rkn/db/errors';
import { bookings } from '@rkn/db/schema';
import {
  type BookingView,
  baht,
  describePeople,
  describeStay,
  hourInThailand,
  isMoneyUnchecked,
  nightsOf,
  shortDate,
  todayInThailand,
} from '@rkn/shared';
import { and, eq, gte, inArray, not, or } from 'drizzle-orm';
import { present, selectBookings } from './bookings.ts';
import { backupDaily } from './daily-backup.ts';
import { type Db, expireHolds, getDb, loadSettings } from './db.ts';
import { syncErasedList } from './erased-list.ts';
import { cleanUp } from './files.ts';
import { lineReady, sendOnce, tryEach } from './line.ts';

/** ชื่อ เบอร์ จองอะไร และกี่คน ส่วนที่ทั้งสองข้อความบอกเหมือนกัน */
const guestLines = (b: BookingView) => [
  [b.guestName, b.phone].filter(Boolean).join(' '),
  [describeStay(b), describePeople(b)].filter(Boolean).join(' · '),
];

function depositLine(b: BookingView): string {
  if (b.depositWaived) return 'ไม่เก็บมัดจำ';
  const amount = `มัดจำ ${baht(b.deposit)}`;
  // สลิปบนเว็บไม่ได้บอกว่าเงินเข้าจริง ที่บ้านต้องเทียบกับธนาคารเอง
  if (b.status === 'pending_review')
    return `${amount} มีสลิปแล้ว\nเทียบกับเงินเข้าใน LINE ธนาคาร แล้วกดรับมัดจำในหลังบ้าน`;
  if (isMoneyUnchecked(b))
    return `${amount} ยืนยันจาก QR สลิป\nยังไม่รู้ว่าเงินเข้าจริง เทียบกับ LINE ธนาคาร แล้วกดเงินเข้าแล้ว หรือแจ้งปัญหาสลิป ในหลังบ้าน`;
  return `${amount} รับแล้ว`;
}

export function bookedText(b: BookingView): string {
  const nights = nightsOf(b.checkIn, b.checkOut).length;
  return [
    'จองใหม่จากเว็บ',
    ...guestLines(b),
    `เข้าพัก ${shortDate(b.checkIn)} (${nights} คืน)`,
    depositLine(b),
  ].join('\n');
}

export function arrivalText(today: string, arriving: BookingView[]): string {
  const rows = arriving.map((b) => {
    const collect = b.balance > 0 ? `เก็บ ${baht(b.balance)}` : 'จ่ายครบแล้ว';
    const unpaid =
      b.status === 'pending_deposit'
        ? ' (ยังไม่ได้มัดจำ)'
        : b.status === 'pending_review' || isMoneyUnchecked(b)
          ? ' (ยังไม่ได้เช็กเงินมัดจำ)'
          : '';
    return [...guestLines(b), `${collect}${unpaid}`].join('\n');
  });
  return [`แขกเข้าพักวันนี้ ${shortDate(today)}`, ...rows].join('\n\n');
}

/** จองจากเว็บแล้วส่ง LINE ไม่ผ่าน ลองใหม่ได้นานเท่านี้ ต้องสั้นกว่าอายุบันทึกการส่ง ไม่อย่างนั้นจะส่งซ้ำ */
const NEW_BOOKING_WINDOW = 48 * 3_600_000;

/** เว็บแจ้งตอนแนบสลิป จึงนับเวลาลองใหม่จากตอนนั้น */
const bookedAt = (b: BookingView) => Math.max(b.createdAt, b.slipAt ?? 0);

interface Message {
  key: string;
  text: string;
}

/** รายการที่ยังไม่ยกเลิกและยังไม่หมดเวลา ตามเงื่อนไขที่ให้ */
async function openBookings(db: Db, now: number, today: string) {
  const [rows, settings] = await Promise.all([
    selectBookings(db)
      .where(
        and(
          not(inArray(bookings.status, ['cancelled', 'expired'])),
          or(
            gte(bookings.createdAt, now - NEW_BOOKING_WINDOW),
            gte(bookings.slipAt, now - NEW_BOOKING_WINDOW),
            eq(bookings.checkIn, today),
          ),
        ),
      )
      .orderBy(bookings.createdAt),
    loadSettings(db),
  ]);
  return rows.map((b) => present(b, settings, now)).filter((b) => !b.erased);
}

/** งานตามเวลา เรียกทุกนาที */
export async function runJobs(now: number) {
  const db = getDb();
  if (!lineReady()) return;
  await expireHolds(db, now);
  const today = todayInThailand(now);
  const list = await openBookings(db, now, today);
  const messages: Message[] = list
    .filter(
      (b) =>
        // ที่บ้านลงเองรู้อยู่แล้ว ไม่ต้องแจ้ง รอข้อความเช้าวันเข้าพัก
        b.source === 'web' &&
        bookedAt(b) >= now - NEW_BOOKING_WINDOW &&
        // ลูกค้ากดจองแต่ยังไม่แนบสลิป ยังไม่ใช่การจองที่ที่บ้านต้องรู้
        b.status !== 'pending_deposit',
    )
    .map((b) => ({ key: `booked:${b.id}`, text: bookedText(b) }));
  const hour = hourInThailand(now);
  const arriving = list.filter(
    (b) =>
      b.checkIn === today &&
      ['pending_deposit', 'pending_review', 'confirmed', 'checked_in'].includes(b.status),
  );
  if (hour >= 6 && hour < 11 && arriving.length > 0)
    messages.push({ key: `arrive:${today}`, text: arrivalText(today, arriving) });
  // ข้อความหนึ่งส่งไม่ผ่าน ข้อความอื่นต้องยังไปถึง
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
