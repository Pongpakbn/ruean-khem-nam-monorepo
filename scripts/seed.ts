// ใส่การจองตัวอย่างผ่าน API ของ pnpm dev ที่เปิดอยู่ ใช้กับฐานข้อมูลที่ยังว่างเท่านั้น
const API = 'http://localhost:3000/admin/api';

type Booking = { id: string; version: number };

async function call<T = unknown>(method: string, path: string, body?: object): Promise<T> {
  const res = await fetch(API + path, {
    method,
    headers: body ? { 'content-type': 'application/json' } : {},
    body: body && JSON.stringify(body),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(`${method} ${path}: ${JSON.stringify(data)}`);
  return data as T;
}

const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Bangkok' });
const day = (n: number) => today.format(Date.now() + n * 86_400_000);

let phone = 810000000;
const book = (from: number, nights: number, name: string, o: object = {}) =>
  call<Booking>('POST', '/bookings', {
    checkIn: day(from),
    checkOut: day(from + nights),
    cabin: true,
    campGuests: 0,
    guestName: `ตัวอย่าง ${name}`,
    phone: `0${phone++}`,
    ...o,
  });
const act = (b: Booking, action: string) =>
  call<Booking>('POST', `/bookings/${b.id}/actions`, { action, version: b.version });

try {
  const old = await Promise.all(
    ['upcoming', 'past'].map((when) => call<Booking[]>('GET', `/bookings?when=${when}`)),
  );
  if (old.flat().length > 0) {
    console.error('มีการจองอยู่แล้ว ไม่ใส่ตัวอย่างให้ เพื่อไม่ให้ปนกับข้อมูลเดิม');
    process.exit(1);
  }
  await act(await act(await book(0, 2, 'เอ'), 'receive_deposit'), 'check_in');
  await act(await book(4, 1, 'บี', { campGuests: 4, note: 'มาถึงประมาณสองทุ่ม' }), 'receive_deposit');
  await book(9, 2, 'ซี', { cabin: false, campGuests: 6 });
  await act(await book(13, 1, 'ดี'), 'waive_deposit');
  await call('POST', '/closures', { from: day(6), to: day(7), reason: 'ซ่อมแซม' });
  console.log('ใส่ตัวอย่างแล้ว 4 การจอง และปิดวันไว้ 2 คืน');
} catch (error) {
  if (error instanceof TypeError) {
    console.error('ต่อระบบไม่ได้ เปิด pnpm dev ไว้ในอีกหน้าต่างก่อน');
    process.exit(1);
  }
  throw error;
}
