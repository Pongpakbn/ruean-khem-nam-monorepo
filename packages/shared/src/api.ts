import type { BookingAction, BookingStatus, CancellationPolicy } from './booking.ts';
import type { Rates, Stay } from './pricing.ts';

// รูปแบบข้อมูลที่ api ส่งให้หน้าจอ ทั้งสองฝั่งใช้ type เดียวกัน

export interface BookingView extends Stay {
  id: string;
  version: number;
  status: BookingStatus;
  source: 'phone' | 'walk_in' | 'other' | 'web';
  guestName: string;
  phone: string;
  note: string;
  rates: Rates;
  total: number;
  deposit: number;
  depositWaived: boolean;
  depositPaid: number;
  balance: number;
  holdExpiresAt: number | null;
  originalCheckIn: string;
  lateMoves: number;
  cancelledBy: 'guest' | 'us' | null;
  cancelReason: string | null;
  refundDue: number | null;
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

export type BookingDetail = BookingView & { activity: Activity[] };

export interface Holiday {
  date: string;
  name: string;
}

export interface CalendarNight {
  night: string;
  closedReason: string | null;
  bookingId: string | null;
  guestName: string | null;
  status: BookingStatus | null;
}

export interface AdminCalendar {
  nights: CalendarNight[];
  holidays: Holiday[];
}
