import { addDays, isDate, WEB_MAX_NIGHTS, webCheckInRange } from '@rkn/shared';

/** พักต่อกันได้กี่คืนนับจากคืนนั้น คืนนั้นไม่ว่างได้ 0 */
export function nightsFrom(night: string, free: (night: string) => boolean): number {
  let nights = 0;
  while (nights < WEB_MAX_NIGHTS && free(addDays(night, nights))) nights += 1;
  return nights;
}

export const bookingHref = (checkIn: string, nights: number) =>
  `/booking?checkIn=${checkIn}&nights=${nights}`;

/** อ่านวันจาก URL ของหน้าจอง ผิดรูปแบบหรือเป็นวันที่จองบนเว็บไม่ได้คืน null */
export function readStay(
  query: Record<string, string | string[] | undefined>,
  today: string,
): { checkIn: string; nights: number } | null {
  const { checkIn, nights } = query;
  // ค่าซ้ำใน URL มาเป็นรายการ ไม่เดาว่าจะใช้ค่าไหน
  if (typeof checkIn !== 'string' || typeof nights !== 'string') return null;
  const count = Number(nights);
  if (!/^\d$/.test(nights) || count < 1 || count > WEB_MAX_NIGHTS) return null;
  const { from, to } = webCheckInRange(today);
  if (!isDate(checkIn) || checkIn < from || checkIn > to) return null;
  return { checkIn, nights: count };
}
