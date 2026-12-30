import { z } from 'zod';

const baht = z.int().min(0).max(1_000_000);
/** ลิงก์จะไปอยู่บนเว็บลูกค้า จึงรับเฉพาะ https */
const link = z
  .string()
  .trim()
  .max(500)
  .refine((v) => v === '' || (/^https:\/\//.test(v) && URL.canParse(v)), 'ลิงก์ต้องขึ้นต้นด้วย https://');

/** ค่าที่แก้ได้ในหลังบ้าน ค่า null คือยังรอข้อมูลจากเจ้าของ */
export const settingsSchema = z.strictObject({
  cabinPrice: baht,
  campPrice: baht,
  extraBedPrice: baht.nullable(),
  extraBedCount: z.int().min(0).max(20).nullable(),
  /** ค่าใช้ศาลาครัวกลางและอุปกรณ์ ต่อคืนต่อการจอง 0 คือไม่เก็บ */
  commonFee: baht,
  campMaxGuests: z.int().min(1).max(200).nullable(),
  /** ยอดขั้นต่ำต่อคืน เมื่อจองลานอย่างเดียวในคืนศุกร์ เสาร์ หรือวันหยุด */
  campPeakMinimum: baht,
  /** ยอดเดียวต่อการจอง ไม่คูณจำนวนคืนหรือคน */
  depositAmount: baht.min(1),
  holdHours: z.int().min(1).max(72),
  /** เข้าพักวันนี้หรือพรุ่งนี้ */
  holdHoursSoon: z.int().min(1).max(72),
  /** ยกเลิกก่อนกี่วันได้มัดจำคืนเต็ม */
  fullRefundDays: z.int().min(1).max(90),
  /** เลื่อนได้ภายในกี่เดือนจากวันเข้าพักเดิม */
  moveWithinMonths: z.int().min(1).max(24),
  bankName: z.string().trim().max(100),
  bankAccountName: z.string().trim().max(100),
  bankAccountNumber: z.string().trim().max(50),
  /** ใช้วาด QR ในหน้าโอน เก็บเป็นตัวเลขล้วน ว่างคือไม่มี QR */
  promptPayId: z
    .string()
    .transform((v) => v.replace(/[\s-]/g, ''))
    .pipe(z.string().regex(/^(0\d{9}|\d{13})?$/, 'พร้อมเพย์ใส่เบอร์มือถือ 10 หลักหรือเลข 13 หลัก')),
  /** แจ้งเตือนทาง LINE */
  notifyMorning: z.boolean(),
  notifyHold: z.boolean(),
  /** ส่งรายการจองล่วงหน้าทุกเย็น ไว้ดูวันว่างตอนเน็ตที่บ้านดับ */
  notifyEvening: z.boolean(),
  /** ลูกค้าจองเองบนเว็บได้ */
  webBooking: z.boolean(),
  /** รายการจากเว็บที่ยังรอโอนหรือรอตรวจ มีได้พร้อมกันกี่รายการ กันคนป่วนจองจนเต็มปฏิทิน */
  webOpenMax: z.int().min(1).max(50),
  /** ข้อความและลิงก์บนเว็บลูกค้า */
  siteHeadline: z.string().trim().max(120),
  siteIntro: z.string().trim().max(2000),
  sitePhone: z.string().trim().max(30),
  siteLine: link,
  siteFacebook: link,
  siteTiktok: link,
  siteMap: link,
});
export type Settings = z.infer<typeof settingsSchema>;

export const settingsUpdateSchema = settingsSchema
  .partial()
  .refine((v) => Object.keys(v).length > 0, 'ไม่มีค่าที่ต้องแก้');

export const DEFAULT_SETTINGS: Settings = {
  cabinPrice: 1000,
  campPrice: 150,
  extraBedPrice: null,
  extraBedCount: null,
  commonFee: 0,
  campMaxGuests: null,
  campPeakMinimum: 100,
  depositAmount: 500,
  holdHours: 3,
  holdHoursSoon: 1,
  fullRefundDays: 7,
  moveWithinMonths: 3,
  bankName: '',
  bankAccountName: '',
  bankAccountNumber: '',
  promptPayId: '',
  notifyMorning: true,
  notifyHold: true,
  notifyEvening: true,
  webBooking: false,
  webOpenMax: 5,
  // ข้อความและช่องทางติดต่อจาก landing page เดิม แก้ได้ในหน้าตั้งค่า
  siteHeadline: 'นอนฟังเสียงน้ำ',
  siteIntro: 'บ้านหนึ่งหลัง ลานกว้างใต้ร่มปาล์ม\nและลำธารที่ไหลผ่านหน้าระเบียงทั้งวันทั้งคืน',
  sitePhone: '081-0801287, 085-6912096',
  siteLine: '',
  siteFacebook:
    'https://www.facebook.com/p/Ruean-Khem-Nam-%E0%B9%80%E0%B8%A3%E0%B8%B7%E0%B8%AD%E0%B8%99%E0%B9%80%E0%B8%82%E0%B9%87%E0%B8%A1%E0%B8%99%E0%B9%89%E0%B8%B3-100063522123847/',
  siteTiktok: 'https://www.tiktok.com/@rueankhemnam',
  siteMap:
    'https://www.google.com/maps/search/?api=1&query=%E0%B9%80%E0%B8%A3%E0%B8%B7%E0%B8%AD%E0%B8%99%E0%B9%80%E0%B8%82%E0%B9%87%E0%B8%A1%E0%B8%99%E0%B9%89%E0%B8%B3%20%E0%B8%81%E0%B8%B0%E0%B8%9B%E0%B8%87%20%E0%B8%9E%E0%B8%B1%E0%B8%87%E0%B8%87%E0%B8%B2',
};
