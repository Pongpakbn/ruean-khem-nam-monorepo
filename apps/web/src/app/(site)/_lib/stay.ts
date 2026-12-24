import {
  addDays,
  isDate,
  type NightRange,
  nightsOf,
  pickNight,
  WEB_MAX_NIGHTS,
  webCheckInRange,
} from '@rkn/shared';

type Free = (night: string) => boolean;
/** 'long' คือยาวเกินที่จองบนเว็บได้ null คือไม่มีคืนที่เลือก */
type Chosen = NightRange | 'long' | null;

/** แตะคืนหนึ่งแล้วช่วงที่เลือกเป็นอะไร กติกาเดียวกับปฏิทินหลังบ้าน */
export function tapNight(range: NightRange | null, night: string, free: Free): Chosen {
  const next = pickNight(range, night, free);
  return next && nightsOf(next.from, addDays(next.to, 1)).length > WEB_MAX_NIGHTS ? 'long' : next;
}

/** ลากจากคืนหนึ่งไปอีกคืน ย้อนหลังก็ได้ มีคืนเต็มคั่นได้ null คือคงช่วงเดิมไว้ */
export function dragNights(anchor: string, night: string, free: Free): Chosen {
  const [first, end] = anchor < night ? [anchor, night] : [night, anchor];
  if (first === end) return { from: first, to: first };
  const next = tapNight({ from: first, to: first }, end, free);
  return next && next !== 'long' && next.from !== first ? null : next;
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
