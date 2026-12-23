import type { People } from './api.ts';
import type { Stay } from './pricing.ts';

// ข้อความที่ทั้งหน้าจอและ LINE ใช้เหมือนกัน
export const baht = (n: number): string => `${n.toLocaleString('th-TH')} บาท`;

export const describeStay = (s: Pick<Stay, 'cabin' | 'extraBeds' | 'campGuests'>): string =>
  [
    s.cabin && 'บ้านพัก',
    s.extraBeds > 0 && `เตียงเสริม ${s.extraBeds}`,
    s.campGuests > 0 && `กางเต็นท์ ${s.campGuests} คน`,
  ]
    .filter(Boolean)
    .join(' + ');

/** "3 คน (ผู้ใหญ่ 2 เด็ก 1)" ยังไม่ได้ถามจำนวนคนได้ข้อความว่าง */
export const describePeople = ({ adults, children }: People): string => {
  if (adults === null) return '';
  const total = adults + (children ?? 0);
  return children ? `${total} คน (ผู้ใหญ่ ${adults} เด็ก ${children})` : `ผู้ใหญ่ ${adults} คน`;
};

const short = new Intl.DateTimeFormat('th-TH', {
  weekday: 'short',
  day: 'numeric',
  month: 'short',
  timeZone: 'UTC',
});
export const shortDate = (date: string): string => short.format(new Date(`${date}T00:00:00Z`));
