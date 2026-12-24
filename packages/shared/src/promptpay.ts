import { crc16 } from './slip.ts';

const field = (id: string, value: string) => id + String(value.length).padStart(2, '0') + value;

/**
 * ข้อความใน QR พร้อมเพย์ตามมาตรฐาน EMV พร้อมยอดเป็นบาท แอปธนาคารสแกนแล้วยอดขึ้นเอง
 * id เป็นตัวเลขล้วน เบอร์มือถือ 10 หลักหรือเลขประจำตัว 13 หลัก
 */
export function promptPayText(id: string, baht: number): string {
  // เบอร์มือถือส่งเป็น 0066 ตามด้วยเบอร์ที่ตัด 0 หน้าออก
  const to = id.length === 10 ? field('01', `0066${id.slice(1)}`) : field('02', id);
  const body = [
    field('00', '01'),
    // 12 คือใช้ครั้งเดียว เพราะมียอดอยู่ใน QR
    field('01', '12'),
    field('29', field('00', 'A000000677010111') + to),
    field('58', 'TH'),
    field('53', '764'),
    field('54', baht.toFixed(2)),
    '6304',
  ].join('');
  return body + crc16(body);
}
