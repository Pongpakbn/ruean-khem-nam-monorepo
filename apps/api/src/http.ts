import { zValidator } from '@hono/zod-validator';
import { DrizzleQueryError } from 'drizzle-orm/errors';
import type { ErrorHandler } from 'hono';
import { type ZodType, z } from 'zod';
import { th } from 'zod/locales';

z.config(th());

export type ErrorCode =
  'invalid' | 'unauthorized' | 'not_found' | 'night_taken' | 'stale' | 'not_allowed' | 'limited';

const HTTP_STATUS = {
  invalid: 400,
  unauthorized: 401,
  not_found: 404,
  night_taken: 409,
  stale: 409,
  not_allowed: 409,
  limited: 429,
} as const satisfies Record<ErrorCode, number>;

/** ข้อผิดพลาดที่บอกผู้ใช้ได้ตรง ๆ */
export class AppError extends Error {
  readonly code: ErrorCode;
  readonly detail?: Record<string, unknown>;
  constructor(code: ErrorCode, message: string, detail?: Record<string, unknown>) {
    super(message);
    this.code = code;
    this.detail = detail;
  }
}

export const onError: ErrorHandler = (err, c) => {
  if (err instanceof AppError)
    return c.json(
      { error: { code: err.code, message: err.message, ...err.detail } },
      HTTP_STATUS[err.code],
    );
  // ข้อผิดพลาดของฐานข้อมูลพ่วงค่าที่ส่งไปด้วย พิมพ์ทั้งก้อนแล้วชื่อกับเบอร์ลูกค้าจะไปค้างใน log ซึ่งตามไปลบไม่ได้
  if (err instanceof DrizzleQueryError)
    console.error('คำสั่งฐานข้อมูลไม่สำเร็จ', err.query, err.cause?.message);
  else console.error(err);
  return c.json({ error: { code: 'internal', message: 'ระบบขัดข้อง ลองใหม่อีกครั้ง' } }, 500);
};

export function firstIssue(error: z.core.$ZodError): AppError {
  const issue = error.issues[0];
  return new AppError('invalid', issue?.message ?? 'ข้อมูลไม่ถูกต้อง', {
    field: issue?.path.join('.') ?? '',
  });
}

export const valid = <T extends ZodType, K extends 'json' | 'query' | 'param'>(
  target: K,
  schema: T,
) =>
  zValidator(target, schema, (result) => {
    if (!result.success) throw firstIssue(result.error);
  });
