import { z } from 'zod';
import type { BookingView } from './api.ts';
import { isAutoBooked } from './booking.ts';
import { HEARD_FROM } from './customers.ts';
import { addDays, addMonths, daysBetween, todayInThailand } from './dates.ts';
import { CABIN_GUESTS, sleeps } from './pricing.ts';
import { dateSchema, phoneSchema } from './schemas.ts';
import type { Settings } from './settings.ts';

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;

/** จองบนเว็บได้ครั้งละกี่คืน และล่วงหน้ากี่เดือน */
export const WEB_MAX_NIGHTS = 3;
export const WEB_MONTHS_AHEAD = 6;
/** เวลาให้โอนและแนบสลิป ไม่เลื่อนไปเช้าเหมือนรายการที่แอดมินลง ลูกค้าอยู่หน้าจออยู่แล้ว */
export const WEB_HOLD = 15 * MINUTE;
/** แนบสลิปช้าได้ไม่เกินเท่านี้หลังหมดเวลา ถ้าวันยังว่างจะได้วันเดิมคืน */
export const LATE_SLIP = 24 * HOUR;
/** สลิปรอตรวจนานเท่านี้ถือว่าค้าง */
export const REVIEW_WITHIN = 24 * HOUR;
/** สลิปได้ไม่เกินกี่รูปต่อการจอง */
export const MAX_SLIPS = 5;

const people = z.int().min(0).max(200);
const webStayShape = {
  checkIn: dateSchema,
  checkOut: dateSchema,
  cabin: z.boolean(),
  campGuests: people,
  extraBeds: z.int().min(0).max(20).default(0),
  adults: people.min(1, 'ต้องมีผู้ใหญ่อย่างน้อย 1 คน'),
  children: people.default(0),
};

/** ลูกค้าส่งได้เท่านี้ ช่องอื่น เช่น ส่วนลดหรือยกเว้นมัดจำ ส่งมาก็ไม่รับ */
export const webStaySchema = z.strictObject(webStayShape);
export type WebStay = z.infer<typeof webStaySchema>;

export const webBookingSchema = z.strictObject({
  ...webStayShape,
  guestName: z.string().trim().min(1, 'ใส่ชื่อผู้จอง').max(100),
  phone: phoneSchema,
  /** รู้จักเราจากไหน ไม่บังคับ */
  heardFrom: z.enum(HEARD_FROM).optional(),
  /** ยอดรวมที่ลูกค้าเห็นตอนกด ใช้เทียบว่าราคาเพิ่งเปลี่ยนไหมเท่านั้น ไม่ได้ใช้คิดเงิน */
  total: z.int().min(0),
  /** รหัสสุ่มของการกดครั้งนี้ ส่งซ้ำได้การจองเดิม */
  requestKey: z.uuid(),
  /** ผลจากระบบกันบอต มีเฉพาะเมื่อเปิดใช้ */
  botCheck: z.string().max(4000).optional(),
});
export type WebBooking = z.infer<typeof webBookingSchema>;
export type WebBookingRequest = z.input<typeof webBookingSchema>;

/** วันแรกและวันสุดท้ายที่เลือกเข้าพักบนเว็บได้ เข้าพักวันนี้ต้องโทร */
export const webCheckInRange = (today: string) => ({
  from: addDays(today, 1),
  to: addMonths(today, WEB_MONTHS_AHEAD),
});

/** เหตุผลที่จองแบบนี้บนเว็บไม่ได้ ใช้ทั้งในฟอร์มและที่ API จองได้คืน null */
export function webStayProblem(
  s: WebStay,
  today: string,
  limits: Pick<Settings, 'campMaxGuests' | 'extraBedCount' | 'extraBedPrice'>,
): { field: keyof WebStay; message: string } | null {
  const nights = daysBetween(s.checkIn, s.checkOut);
  const { from, to } = webCheckInRange(today);
  if (nights < 1) return { field: 'checkOut', message: 'วันออกต้องอยู่หลังวันเข้าพัก' };
  if (s.checkIn < from) return { field: 'checkIn', message: 'เข้าพักวันนี้ กรุณาโทรหาเรา' };
  if (s.checkIn > to)
    return { field: 'checkIn', message: `จองล่วงหน้าได้ไม่เกิน ${WEB_MONTHS_AHEAD} เดือน` };
  if (nights > WEB_MAX_NIGHTS)
    return { field: 'checkOut', message: `จองบนเว็บได้ครั้งละไม่เกิน ${WEB_MAX_NIGHTS} คืน` };
  if (!s.cabin && s.campGuests === 0)
    return { field: 'cabin', message: 'เลือกบ้านพักหรือลานกางเต็นท์ก่อน' };
  if (s.campGuests > s.adults + s.children)
    return { field: 'campGuests', message: 'คนกางเต็นท์มากกว่าจำนวนคนที่มา' };
  if (limits.campMaxGuests !== null && s.campGuests > limits.campMaxGuests)
    return { field: 'campGuests', message: `ลานรับได้ไม่เกิน ${limits.campMaxGuests} คน` };
  const beds = limits.extraBedPrice === null ? 0 : (limits.extraBedCount ?? 0);
  if (s.extraBeds > (s.cabin ? beds : 0))
    return { field: 'extraBeds', message: `เตียงเสริมเลือกได้ไม่เกิน ${s.cabin ? beds : 0} เตียง` };
  if (s.adults > (s.cabin ? CABIN_GUESTS + s.extraBeds : 0) + s.campGuests)
    return { field: 'adults', message: 'ที่นอนไม่พอกับจำนวนผู้ใหญ่ เพิ่มคนกางเต็นท์หรือโทรหาเรา' };
  // เด็กนับเป็นคนด้วย เกินที่นอนต้องใช้เตียงเสริม ซึ่งที่บ้านตกลงกับลูกค้าเอง และลงการจองให้ได้ไม่จำกัด
  if (s.adults + s.children > sleeps(s))
    return s.cabin
      ? {
          field: 'children',
          message:
            s.extraBeds < beds
              ? 'ที่นอนไม่พอรวมเด็ก เพิ่มเตียงเสริมหรือโทรหาเรา'
              : `บ้านพักนอนได้ ${CABIN_GUESTS + s.extraBeds} คนรวมเด็ก ถ้ามามากกว่านี้ โทรคุยเรื่องเตียงเสริมกับเราก่อน`,
        }
      : { field: 'campGuests', message: 'ลานคิดตามจำนวนคน ใส่คนกางเต็นท์ให้ครบทุกคนรวมเด็ก' };
  return null;
}

/** เปิดรับจองบนเว็บได้เมื่อมีข้อมูลพวกนี้ครบ คืนชื่อค่าที่ยังขาด */
export const missingForWeb = (s: Settings): (keyof Settings)[] =>
  (['bankName', 'bankAccountName', 'bankAccountNumber', 'campMaxGuests'] as const).filter(
    (key) => s[key] === '' || s[key] === null,
  );

/**
 * on ใส่กุญแจกันบอตครบ, dev ไม่มีกุญแจแต่รันตอนพัฒนาจึงข้ามให้, missing ไม่มีกุญแจ รับจองบนเว็บไม่ได้
 */
export type BotCheckState = 'on' | 'dev' | 'missing';

/** ช่วง 15 นาทีแรกที่ลูกค้ากำลังโอนเอง ที่บ้านยังไม่ต้องทำอะไร */
export const isFirstWebHold = (
  b: Pick<BookingView, 'source' | 'status' | 'holdExpiresAt' | 'createdAt'>,
): boolean =>
  b.source === 'web' &&
  b.status === 'pending_deposit' &&
  b.holdExpiresAt !== null &&
  b.holdExpiresAt <= b.createdAt + WEB_HOLD;

/** มีสลิปที่ที่บ้านยังไม่ได้เช็กเงิน รวมรายการที่ระบบยืนยันเองแล้ว */
const awaitsMoneyCheck = (b: Pick<BookingView, 'status' | 'slipAt'>): boolean =>
  b.status === 'pending_review' || isAutoBooked(b);

/** สลิปที่ต้องรีบตรวจ: ค้างเกินกำหนด หรืออีกไม่เกิน 2 วันจะเข้าพัก */
export const reviewOverdue = (b: Pick<BookingView, 'status' | 'slipAt'>, now: number): boolean =>
  awaitsMoneyCheck(b) && b.slipAt !== null && now - b.slipAt >= REVIEW_WITHIN;
export const reviewUrgent = (
  b: Pick<BookingView, 'status' | 'slipAt' | 'checkIn'>,
  now: number,
): boolean =>
  awaitsMoneyCheck(b) &&
  (reviewOverdue(b, now) || daysBetween(todayInThailand(now), b.checkIn) <= 2);
