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
  campMaxGuests: z.int().min(1).max(200).nullable(),
  /** ยอดขั้นต่ำต่อคืน เมื่อจองลานอย่างเดียวในคืนศุกร์ เสาร์ หรือวันหยุด */
  campPeakMinimum: baht,
  depositPercent: z.int().min(0).max(100),
  depositMinimum: baht,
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
  /** แจ้งเตือนทาง LINE */
  notifyMorning: z.boolean(),
  notifyHold: z.boolean(),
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
  campMaxGuests: null,
  campPeakMinimum: 100,
  depositPercent: 50,
  depositMinimum: 300,
  holdHours: 3,
  holdHoursSoon: 1,
  fullRefundDays: 7,
  moveWithinMonths: 3,
  bankName: '',
  bankAccountName: '',
  bankAccountNumber: '',
  notifyMorning: true,
  notifyHold: true,
  siteHeadline: '',
  siteIntro: '',
  sitePhone: '',
  siteLine: '',
  siteFacebook: '',
  siteTiktok: '',
  siteMap: '',
};
