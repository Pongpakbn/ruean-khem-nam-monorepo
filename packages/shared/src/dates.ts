export const TIME_ZONE = 'Asia/Bangkok';

const bangkokDate = new Intl.DateTimeFormat('en-CA', {
  timeZone: TIME_ZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

/** วันที่ตามเวลาไทยแบบ YYYY-MM-DD ไม่ขึ้นกับเขตเวลาของเครื่องที่รัน */
export const todayInThailand = (now: Date | number = Date.now()): string => bangkokDate.format(now);

/** ชั่วโมงตามเวลาไทย ไทยไม่มีการปรับเวลาตามฤดู */
export const hourInThailand = (now: number): number => new Date(now + 7 * 3_600_000).getUTCHours();

// วันที่ล้วนไม่มีเวลา คำนวณใน UTC เสมอ ผลจึงไม่ขึ้นกับเขตเวลาของเครื่อง
const DAY = 86_400_000;
const toUtc = (date: string): number => Date.parse(`${date}T00:00:00Z`);
const fromUtc = (ms: number): string => new Date(ms).toISOString().slice(0, 10);

export const isDate = (value: string): boolean =>
  /^\d{4}-\d{2}-\d{2}$/.test(value) &&
  !Number.isNaN(toUtc(value)) &&
  fromUtc(toUtc(value)) === value;

export const addDays = (date: string, days: number): string => fromUtc(toUtc(date) + days * DAY);

export const daysBetween = (from: string, to: string): number => (toUtc(to) - toUtc(from)) / DAY;

/** เพิ่มเดือน ถ้าเดือนปลายทางไม่มีวันนั้น ใช้วันสุดท้ายของเดือน (31 ม.ค. + 1 = 28 ก.พ.) */
export function addMonths(date: string, months: number): string {
  const d = new Date(toUtc(date));
  const day = d.getUTCDate();
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() + months);
  const last = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
  d.setUTCDate(Math.min(day, last));
  return fromUtc(d.getTime());
}

/** คืนที่เข้าพัก ไม่รวมวันออก */
export const nightsOf = (checkIn: string, checkOut: string): string[] =>
  Array.from({ length: Math.max(0, daysBetween(checkIn, checkOut)) }, (_, i) =>
    addDays(checkIn, i),
  );

/** คืนวันศุกร์และคืนวันเสาร์ */
export const isWeekendNight = (night: string): boolean =>
  [5, 6].includes(new Date(toUtc(night)).getUTCDay());
