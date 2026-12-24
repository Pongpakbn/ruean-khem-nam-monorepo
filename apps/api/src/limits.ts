import type { Context as HonoContext } from 'hono';
import { AppError } from './http.ts';

/**
 * จองเกินเพดานไม่ว่าข้อไหน ปิดรับจองอยู่ หรือกดถี่เกินไป ตอบเหมือนกันหมด
 * คนอื่นจึงใช้คำตอบนี้เดาไม่ได้ว่าเบอร์ไหนมีการจองอยู่
 */
export const webBusy = () => new AppError('limited', 'จองบนเว็บไม่ได้ตอนนี้ กรุณาโทรหาเรา');

const HOUR = 3_600_000;
const LIMITS = {
  book: { max: 5, every: HOUR },
  slip: { max: 10, every: HOUR },
  quote: { max: 60, every: 60_000 },
} as const;

/** จำในหน่วยความจำ ไม่เก็บที่อยู่เน็ตของลูกค้าลงฐานข้อมูล ปิดเปิดระบบแล้วเริ่มนับใหม่ */
const counts = new Map<string, { count: number; until: number }>();

/** IPv6 หนึ่งบ้านได้มาทั้งช่วง นับแยกทีละที่อยู่จะเปลี่ยนไปเรื่อย ๆ ได้ จึงนับ 4 กลุ่มแรก */
function networkOf(address: string): string {
  if (!address.includes(':')) return address;
  const [head = '', tail] = address.toLowerCase().split('::');
  const groups = head.split(':').filter(Boolean);
  const rest = tail?.split(':').filter(Boolean) ?? [];
  const zeros = tail === undefined ? 0 : 8 - groups.length - rest.length;
  return [...groups, ...Array(Math.max(0, zeros)).fill('0'), ...rest].slice(0, 4).join(':');
}

export function limitRate(c: HonoContext, kind: keyof typeof LIMITS, now: number) {
  const { max, every } = LIMITS[kind];
  if (counts.size > 5000)
    for (const [key, { until }] of counts) if (until <= now) counts.delete(key);
  const key = `${kind}:${networkOf(c.req.header('cf-connecting-ip') ?? 'unknown')}`;
  const seen = counts.get(key);
  const current = seen && seen.until > now ? seen : { count: 0, until: now + every };
  current.count += 1;
  counts.set(key, current);
  if (current.count > max) throw webBusy();
}

/** ใช้ในเทสต์ */
export const resetLimits = () => counts.clear();
