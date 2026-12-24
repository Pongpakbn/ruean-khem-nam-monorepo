import { DrizzleQueryError } from 'drizzle-orm/errors';

/**
 * ข้อความของ error ที่พิมพ์หรือแสดงได้ ห้ามใช้ error.message ตรง ๆ
 * เพราะของ Drizzle มีค่าที่ส่งไปฐานข้อมูลด้วย ชื่อ เบอร์ และโน้ตลูกค้าจะไปค้างใน log ซึ่งตามไปลบไม่ได้
 */
export function messageOf(error: unknown): string {
  if (!(error instanceof Error)) return String(error);
  if (error instanceof DrizzleQueryError)
    return `คำสั่งฐานข้อมูลไม่สำเร็จ ${error.query}\n${error.cause?.message ?? ''}`;
  return error.message;
}

/** รายละเอียดสำหรับ log ห้ามพิมพ์ error ทั้งก้อน ของ PostgreSQL ก็พ่วงแถวที่ผิดกฎมาด้วย */
export function describeError(error: unknown): string {
  if (!(error instanceof Error)) return String(error);
  const { name, message, stack = '', cause } = error;
  const code = 'code' in error ? ` (${error.code})` : '';
  // stack ขึ้นต้นด้วยข้อความเดิม เอาเฉพาะส่วนที่บอกว่าเกิดที่บรรทัดไหน
  const start = stack.indexOf(message);
  const where = start < 0 ? '' : stack.slice(start + message.length);
  const why = cause ? `\nสาเหตุ: ${describeError(cause)}` : '';
  return `${name}: ${messageOf(error)}${code}${where}${why}`;
}

/** error ที่ไม่มีใครรับ Node.js จะพิมพ์ทั้งก้อนแล้วปิดโปรแกรม ให้ปิดเหมือนเดิมแต่พิมพ์เฉพาะที่พิมพ์ได้ */
export const exitOnUnexpected = () =>
  process.on('uncaughtException', (error) => {
    console.error('โปรแกรมหยุดเพราะข้อผิดพลาดที่ไม่คาดไว้', describeError(error));
    process.exit(1);
  });
