import { isWeekendNight, nightsOf } from './dates.ts';
import type { Settings } from './settings.ts';

export interface Stay {
  checkIn: string;
  checkOut: string;
  cabin: boolean;
  /** จำนวนคนที่กางเต็นท์ 0 คือไม่ใช้ลาน */
  campGuests: number;
  extraBeds: number;
}

/** ราคาที่เก็บติดไว้กับการจอง ขึ้นราคาทีหลังจึงไม่กระทบรายการเดิม */
export type Rates = Pick<
  Settings,
  | 'cabinPrice'
  | 'campPrice'
  | 'extraBedPrice'
  | 'campPeakMinimum'
  | 'depositPercent'
  | 'depositMinimum'
>;

export const ratesOf = (s: Rates): Rates => ({
  cabinPrice: s.cabinPrice,
  campPrice: s.campPrice,
  extraBedPrice: s.extraBedPrice,
  campPeakMinimum: s.campPeakMinimum,
  depositPercent: s.depositPercent,
  depositMinimum: s.depositMinimum,
});

export interface Quote {
  nights: { night: string; amount: number }[];
  total: number;
  deposit: number;
  /** มีเตียงเสริมแต่ยังไม่ได้ตั้งราคา ยอดนี้จึงยังไม่รวมเตียงเสริม */
  extraBedPricePending: boolean;
}

/** มัดจำตามเปอร์เซ็นต์ (ปัดขึ้น) ไม่ต่ำกว่าขั้นต่ำ และไม่เกินยอดรวม */
export const depositFor = (total: number, rates: Rates): number =>
  Math.min(total, Math.max(rates.depositMinimum, Math.ceil((total * rates.depositPercent) / 100)));

export function quote(stay: Stay, rates: Rates, holidays: ReadonlySet<string>): Quote {
  const base =
    (stay.cabin ? rates.cabinPrice : 0) +
    stay.campGuests * rates.campPrice +
    stay.extraBeds * (rates.extraBedPrice ?? 0);
  const campOnly = !stay.cabin && stay.campGuests > 0;
  const nights = nightsOf(stay.checkIn, stay.checkOut).map((night) => {
    const peak = isWeekendNight(night) || holidays.has(night);
    return { night, amount: campOnly && peak ? Math.max(base, rates.campPeakMinimum) : base };
  });
  const total = nights.reduce((sum, n) => sum + n.amount, 0);
  return {
    nights,
    total,
    deposit: depositFor(total, rates),
    extraBedPricePending: stay.extraBeds > 0 && rates.extraBedPrice === null,
  };
}
