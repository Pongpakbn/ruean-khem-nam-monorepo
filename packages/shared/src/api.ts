import type { StayCheck } from './assets.ts';
import type { BookingAction, BookingSource, BookingStatus, CancellationPolicy } from './booking.ts';
import type { Payment } from './money.ts';
import type { Rates, Stay } from './pricing.ts';
import type { Settings } from './settings.ts';

// รูปแบบข้อมูลที่ api ส่งให้หน้าจอ ทั้งสองฝั่งใช้ type เดียวกัน

/** จำนวนคนที่มา null คือยังไม่ได้ถาม */
export interface People {
  adults: number | null;
  children: number | null;
}

export interface BookingView extends Stay, People {
  id: string;
  version: number;
  customerId: number;
  status: BookingStatus;
  source: BookingSource;
  guestName: string;
  /** ว่างเมื่อลบข้อมูลลูกค้าแล้ว */
  phone: string;
  /** ลบข้อมูลลูกค้าแล้ว ดูได้อย่างเดียว */
  erased: boolean;
  note: string;
  rates: Rates;
  /** ยอดที่ตกลงกันนอกราคาปกติ รวมอยู่ใน total แล้ว ติดลบคือลดให้ */
  adjustment: number;
  total: number;
  deposit: number;
  depositWaived: boolean;
  depositPaid: number;
  /** ค่าที่พักที่รับแล้วทั้งหมด หักยอดที่คืนไป ไม่รวมค่าเสียหาย */
  paid: number;
  /** ยอดค้างที่ยกให้ ไม่ใช่รายรับ */
  writtenOff: number;
  /** ยอดที่ยังต้องเก็บ หักยอดที่ยกให้แล้ว ติดลบคือรับเกิน */
  balance: number;
  holdExpiresAt: number | null;
  /** หมดเวลาโอนเมื่อไร */
  expiredAt: number | null;
  /** มีสลิปรอที่บ้านตรวจตั้งแต่เมื่อไร ไม่มีเป็น null */
  slipAt: number | null;
  originalCheckIn: string;
  lateMoves: number;
  cancelledBy: 'guest' | 'us' | null;
  cancelReason: string | null;
  refundDue: number | null;
  refundedOn: string | null;
  createdAt: number;
  updatedAt: number;
  extraBedPricePending: boolean;
  actions: BookingAction[];
  editable: boolean;
  policy: CancellationPolicy;
}

export interface Activity {
  id: number;
  at: number;
  actor: string;
  action: string;
  bookingId: string | null;
  detail: Record<string, unknown>;
}

/**
 * ผลที่ระบบอ่านจากรูปสลิป บอกได้แค่ว่ามี QR ของสลิป ไม่ได้บอกว่าเงินเข้าจริง
 * reused คือเลขอ้างอิงเคยใช้กับการจองอื่น rejected คือใบที่ที่บ้านตรวจแล้วว่าไม่ถูก
 */
export const SLIP_CHECKS = ['found', 'not_found', 'reused', 'rejected'] as const;
export type SlipCheck = (typeof SLIP_CHECKS)[number];

export type BookingDetail = BookingView & {
  activity: Activity[];
  payments: Payment[];
  slips: { id: string; createdAt: number; check: SlipCheck | null }[];
  check: StayCheck | null;
  /** ไม่นับการจองนี้ */
  history: { visits: number; noShows: number };
};

export interface SitePhoto {
  id: string;
  caption: string;
}
export interface Person {
  actor: string;
  lastAt: number;
}

export interface Holiday {
  date: string;
  name: string;
}

/** ข้อมูลบนเว็บลูกค้า ไม่มีข้อมูลการจองหรือเลขบัญชี */
export interface PublicSite {
  headline: string;
  intro: string;
  phone: string;
  line: string;
  facebook: string;
  tiktok: string;
  map: string;
  photos: SitePhoto[];
  prices: Pick<
    Settings,
    'cabinPrice' | 'campPrice' | 'campPeakMinimum' | 'extraBedPrice' | 'commonFee' | 'depositAmount'
  >;
  policy: Pick<Settings, 'fullRefundDays' | 'moveWithinMonths'>;
  /** null คือตอนนี้จองบนเว็บไม่ได้ หน้าเว็บเป็นแบบโทรจอง */
  webBooking:
    | (Pick<Settings, 'campMaxGuests' | 'extraBedCount'> & {
        /** รหัสสาธารณะของระบบกันบอต ว่างคือไม่ได้เปิดใช้ */
        botKey: string;
      })
    | null;
}

export interface WebQuote {
  total: number;
  deposit: number;
}

/** สถานะที่ลูกค้าเห็น ต่างจากหลังบ้าน เพราะแนบสลิปที่มี QR แล้วถือว่าจองสำเร็จ */
export type GuestState =
  | 'awaiting_transfer'
  | 'slip_rejected'
  | 'awaiting_confirmation'
  | 'booked'
  | 'expired'
  | 'cancelled';

/** การจองที่ลูกค้าเปิดดูจากลิงก์ ไม่มีชื่อ เบอร์ โน้ต ประวัติ หรือรูปสลิป เผื่อลิงก์หลุดไปถึงคนอื่น */
export interface GuestBooking extends Stay, People {
  id: string;
  state: GuestState;
  total: number;
  /** ค่าส่วนกลางที่รวมอยู่ใน total แล้ว 0 คือไม่ได้เก็บ */
  commonFee: number;
  deposit: number;
  /** ยอดที่จ่ายวันเข้าพัก */
  dueAtCheckIn: number;
  /** เวลาที่เหลือ นับจากเซิร์ฟเวอร์ นาฬิกาในเครื่องลูกค้าอาจไม่ตรง */
  holdLeft: number | null;
  /** มีเฉพาะตอนที่ยังต้องโอน */
  bank: {
    name: string;
    accountName: string;
    accountNumber: string;
    /** รูป QR พร้อมเพย์ที่มียอดมัดจำ ไม่ได้ตั้งพร้อมเพย์ไว้คือ null */
    qr: string | null;
  } | null;
  canAttach: boolean;
  /** หมดเวลาแล้ว แต่แนบสลิปตอนนี้ยังได้วันเดิม */
  datesStillFree: boolean;
  /** หมดเวลาแล้ว และได้รับสลิปหรือเงินไว้ ที่บ้านจะติดต่อกลับ */
  lateSlip: boolean;
  /** ระบบรับสลิปแล้ว แต่ที่บ้านยังไม่ได้เช็กว่าเงินเข้า */
  moneyUnchecked: boolean;
  /** เงินคืนของการจองที่จบแบบไม่ได้มา paidOn เป็น null คือยังไม่ได้คืน ไม่มียอดคืนเป็น null */
  refund: { amount: number; paidOn: string | null } | null;
}

/** คืนที่ไม่ว่าง ไม่บอกว่ามีคนจองหรือเราปิด */
export interface PublicCalendar {
  unavailable: string[];
}

export interface CalendarNight {
  night: string;
  closedReason: string | null;
  bookingId: string | null;
  guestName: string | null;
  status: BookingStatus | null;
  /** มีเฉพาะคืนที่มีคนจอง */
  stay: (Pick<Stay, 'cabin' | 'extraBeds' | 'campGuests'> & People) | null;
}

export interface AdminCalendar {
  nights: CalendarNight[];
  holidays: Holiday[];
}
