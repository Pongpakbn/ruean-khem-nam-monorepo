import { z } from 'zod';
import { amountSchema } from './money.ts';

export const CONDITION_LABEL = { good: 'ใช้ได้ดี', worn: 'เริ่มเก่า', broken: 'เสีย' } as const;
export type Condition = keyof typeof CONDITION_LABEL;
const CONDITIONS = Object.keys(CONDITION_LABEL) as [Condition, ...Condition[]];

const quantity = z.int().min(0).max(10_000);

export const itemSchema = z.strictObject({
  name: z.string().trim().min(1, 'ใส่ชื่อของ').max(100),
  /** asset = ของใช้ซ้ำ, supply = ของใช้หมดเปลือง */
  kind: z.enum(['asset', 'supply']),
  location: z.string().trim().max(100).default(''),
  quantity,
  /** ของใช้หมดเปลือง เหลือเท่านี้หรือน้อยกว่าให้เตือน */
  lowAt: quantity.nullable().default(null),
  condition: z.enum(CONDITIONS).default('good'),
  /** อยู่ในรายการเช็กหลังลูกค้าออก */
  inCheck: z.boolean().default(false),
  note: z.string().trim().max(500).default(''),
  fileId: z.uuid().nullable().default(null),
});
export type ItemInput = z.infer<typeof itemSchema>;
export type Item = ItemInput & { id: number };

export const isLow = (i: Pick<Item, 'kind' | 'quantity' | 'lowAt'>): boolean =>
  i.kind === 'supply' && i.lowAt !== null && i.quantity <= i.lowAt;

export const adjustSchema = z.strictObject({ by: z.int().min(-10_000).max(10_000) });

export const checkSchema = z.strictObject({
  issues: z
    .array(
      z.strictObject({
        itemId: z.int().min(1),
        problem: z.enum(['missing', 'broken']),
        quantity: z.int().min(1).max(10_000),
        note: z.string().trim().max(200).default(''),
      }),
    )
    .max(200)
    .refine((l) => new Set(l.map((i) => i.itemId)).size === l.length, 'มีของซ้ำในรายการ'),
});
export type CheckInput = z.infer<typeof checkSchema>;
export interface StayCheck {
  at: number;
  actor: string;
  issues: (CheckInput['issues'][number] & { name: string })[];
}

export const repairSchema = z.strictObject({
  title: z.string().trim().min(1, 'ใส่ว่าซ่อมอะไร').max(150),
  note: z.string().trim().max(500).default(''),
  itemId: z.int().min(1).nullable().default(null),
});
export type RepairInput = z.infer<typeof repairSchema>;

/** ค่าซ่อมลงเป็นรายจ่ายให้เอง ไม่ใส่ = ไม่มีค่าใช้จ่าย */
export const repairDoneSchema = z.strictObject({ cost: amountSchema.nullable().default(null) });

export interface Repair extends RepairInput {
  id: number;
  bookingId: string | null;
  reportedOn: string;
  doneOn: string | null;
  cost: number;
}
