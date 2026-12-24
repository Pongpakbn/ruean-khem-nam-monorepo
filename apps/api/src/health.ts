import { systemHealth } from '@rkn/db/schema';
import type { SystemProblem } from '@rkn/shared';
import { isNotNull } from 'drizzle-orm';
import type { Db } from './db.ts';
import { AppError } from './http.ts';
import { unknownPhones } from './unknown-phone.ts';

type Key = Exclude<SystemProblem['key'], 'phone'>;

/** ข้อผิดพลาดที่เราเขียนเองแสดงได้เลย นอกนั้นดูใน log ของเครื่อง */
const textOf = (error: unknown) =>
  error instanceof AppError ? error.message : 'ต่อไม่ได้ ดูรายละเอียดใน log ของเครื่อง';

/** จดผลล่าสุดของงานเบื้องหลัง error เป็น null คือสำเร็จ */
export async function reportHealth(db: Db, key: Key, now: number, error: unknown = null) {
  const values = error ? { failedAt: now, message: textOf(error) } : { okAt: now, failedAt: null };
  await db
    .insert(systemHealth)
    .values({ key, ...values })
    .onConflictDoUpdate({ target: systemHealth.key, set: values });
}

export async function listProblems(db: Db): Promise<SystemProblem[]> {
  const [rows, unknown] = await Promise.all([
    db.select().from(systemHealth).where(isNotNull(systemHealth.failedAt)),
    unknownPhones(db),
  ]);
  return [
    ...rows.map((r) => ({ key: r.key, at: r.failedAt ?? 0, message: r.message })),
    ...(unknown ? [{ key: 'phone' as const, ...unknown }] : []),
  ];
}
