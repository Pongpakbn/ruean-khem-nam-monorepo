/** ฐานข้อมูลที่โปรเจกต์นี้เปิดให้เองในเครื่อง คนละพอร์ตกับ PostgreSQL ปกติ จะได้ไม่ชนกัน */
export const LOCAL_PORT = 5434;
export const LOCAL_URL = `postgres://rkn:rkn@127.0.0.1:${LOCAL_PORT}/rkn`;

export function databaseUrl(): string {
  const url = process.env.DATABASE_URL;
  if (url) return url;
  if (process.env.NODE_ENV === 'production') throw new Error('ยังไม่ได้ตั้ง DATABASE_URL');
  return LOCAL_URL;
}
