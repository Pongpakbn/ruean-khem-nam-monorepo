/** ฐานข้อมูลจาก compose.yaml ใช้ได้เฉพาะในเครื่อง */
const LOCAL = 'postgres://rkn:rkn@127.0.0.1:5433/rkn';

export function databaseUrl(): string {
  const url = process.env.DATABASE_URL;
  if (url) return url;
  if (process.env.NODE_ENV === 'production') throw new Error('ยังไม่ได้ตั้ง DATABASE_URL');
  return LOCAL;
}
