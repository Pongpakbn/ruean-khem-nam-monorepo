import { daysBetween, isWeekendNight, nightsOf } from './dates.ts';
import type { Settings } from './settings.ts';

export interface Stay {
  checkIn: string;
  checkOut: string;
  cabin: boolean;
  /** จำนวนคนที่กางเต็นท์ 0 คือไม่ใช้ลาน */
  campGuests: number;
  extraBeds: number;
}

/** บ้านพักนอนได้กี่คนโดยไม่เสริมเตียง */
export const CABIN_GUESTS = 2;

/** ที่นอนที่จองไว้พอสำหรับกี่คน */
export const sleeps = (s: Pick<Stay, 'cabin' | 'extraBeds' | 'campGuests'>): number =>
  (s.cabin ? CABIN_GUESTS + s.extraBeds : 0) + s.campGuests;

/** ราคาที่เก็บติดไว้กับการจอง ขึ้นราคาทีหลังจึงไม่กระทบรายการเดิม */
export type Rates = Pick<
  Settings,
  'cabinPrice' | 'campPrice' | 'extraBedPrice' | 'campPeakMinimum' | 'depositAmount'
> & {
  /** การจองก่อนมีค่าส่วนกลางไม่มีค่านี้ คือไม่คิด */
  commonFee?: number;
};

export const ratesOf = (s: Rates): Rates => ({
  cabinPrice: s.cabinPrice,
  campPrice: s.campPrice,
  extraBedPrice: s.extraBedPrice,
  campPeakMinimum: s.campPeakMinimum,
  depositAmount: s.depositAmount,
  commonFee: s.commonFee ?? 0,
});

/** ค่าส่วนกลางทั้งการจอง คิดต่อคืน ไม่คูณจำนวนคน เพราะรับคืนละกลุ่ม */
export const commonFeeOf = (
  s: Pick<Stay, 'checkIn' | 'checkOut'>,
  rates: Pick<Rates, 'commonFee'>,
): number => daysBetween(s.checkIn, s.checkOut) * (rates.commonFee ?? 0);

export interface Quote {
  nights: { night: string; amount: number }[];
  total: number;
  deposit: number;
  /** มีเตียงเสริมแต่ยังไม่ได้ตั้งราคา ยอดนี้จึงยังไม่รวมเตียงเสริม */
  extraBedPricePending: boolean;
}

/** มัดจำเป็นยอดเดียวต่อการจอง แต่ไม่เกินยอดรวม */
export const depositFor = (total: number, rates: Rates): number =>
  Math.min(total, rates.depositAmount);

/** adjustment คือยอดที่ตกลงกันนอกราคาปกติ ติดลบคือลดให้ มากกว่า 0 คือคิดเพิ่ม */
export function quote(
  stay: Stay,
  rates: Rates,
  holidays: ReadonlySet<string>,
  adjustment = 0,
): Quote {
  const base =
    (stay.cabin ? rates.cabinPrice : 0) +
    stay.campGuests * rates.campPrice +
    stay.extraBeds * (rates.extraBedPrice ?? 0);
  const campOnly = !stay.cabin && stay.campGuests > 0;
  const nights = nightsOf(stay.checkIn, stay.checkOut).map((night) => {
    const peak = isWeekendNight(night) || holidays.has(night);
    const room = campOnly && peak ? Math.max(base, rates.campPeakMinimum) : base;
    return { night, amount: room + (rates.commonFee ?? 0) };
  });
  const total = nights.reduce((sum, n) => sum + n.amount, adjustment);
  return {
    nights,
    total,
    deposit: depositFor(total, rates),
    extraBedPricePending: stay.extraBeds > 0 && rates.extraBedPrice === null,
  };
}
