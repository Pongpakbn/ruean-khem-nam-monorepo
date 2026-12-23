import type { StayCheck } from './assets.ts';
import type { BookingAction, BookingStatus, CancellationPolicy } from './booking.ts';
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
  source: 'phone' | 'walk_in' | 'other' | 'web';
  guestName: string;
  phone: string;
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
  balance: number;
  holdExpiresAt: number | null;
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

export type BookingDetail = BookingView & {
  activity: Activity[];
  payments: Payment[];
  slips: { id: string; createdAt: number }[];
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
    'cabinPrice' | 'campPrice' | 'campPeakMinimum' | 'extraBedPrice' | 'depositAmount'
  >;
  policy: Pick<Settings, 'fullRefundDays' | 'moveWithinMonths'>;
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
