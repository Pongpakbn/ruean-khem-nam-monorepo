import { afterEach, expect, test, vi } from 'vitest';
import { adminApi } from '../src/admin.ts';
import { app } from '../src/app.ts';
import { publicApi } from '../src/public.ts';
import { admin, guest, token } from './client.ts';

afterEach(() => vi.unstubAllEnvs());

test('ล็อกอินถูกต้องเข้าได้', async () => {
  expect(await admin('GET', '/health')).toMatchObject({
    status: 200,
    body: { app: 'admin', user: 'a@example.com' },
  });
});

test.each([
  ['ไม่มีตั๋ว', async () => ''],
  ['ตั๋วมั่ว', async () => 'abc.def.ghi'],
  ['ตั๋วปลอมลายเซ็น', () => token({ forged: true })],
  ['ตั๋วของแอปอื่น', () => token({ audience: 'other' })],
  ['ตั๋วจากที่อื่น', () => token({ issuer: 'https://evil.example.com' })],
  ['ตั๋วหมดอายุ', () => token({ expires: '-1h' })],
])('%s เข้าหลังบ้านไม่ได้', async (_, make) => {
  const auth = await make();
  for (const [method, path] of [
    ['GET', '/bookings'],
    ['PATCH', '/settings'],
  ] as const)
    expect((await admin(method, path, method === 'GET' ? undefined : {}, auth)).status).toBe(401);
});

test('ทุกคำสั่งหลังบ้านต้องล็อกอิน รวมคำสั่งที่เพิ่มทีหลัง', async () => {
  const routes = adminApi.routes.filter((r) => r.method !== 'ALL');
  expect(routes.length).toBeGreaterThan(35);
  for (const r of routes) {
    const path = r.path.replace(/:\w+/g, '1');
    expect([path, (await app.request(path, { method: r.method })).status]).toEqual([path, 401]);
  }
});

test('ตั้งค่า Access ไม่ครบ ต้องไม่ให้ใครเข้า', async () => {
  vi.stubEnv('ACCESS_AUD', '');
  expect((await admin('GET', '/bookings')).status).toBe(401);
});

test('ทางลัดตอนพัฒนาใช้ได้เฉพาะเปิดจากเครื่องตัวเอง และไม่มีในตัวที่ใช้จริง', async () => {
  vi.stubEnv('ACCESS_AUD', '');
  vi.stubEnv('ACCESS_TEAM_DOMAIN', '');
  const open = async (host: string, forwarded?: string) =>
    (
      await app.request('/admin/api/health', {
        headers: { host, ...(forwarded !== undefined && { 'x-forwarded-host': forwarded }) },
      })
    ).status;
  expect(await open('localhost:3000')).toBe(401);
  vi.stubEnv('NODE_ENV', 'development');
  expect(await open('localhost:3000')).toBe(200);
  expect(await open('admin.example.com')).toBe(401);
  expect(await open('localhost.example.com')).toBe(401);
  // เปิดผ่านเว็บ: API เห็น host เป็นเครื่องตัวเองเสมอ ต้องดูที่อยู่ที่เว็บส่งต่อมา
  expect(await open('127.0.0.1:4000', 'localhost:3000')).toBe(200);
  expect(await open('127.0.0.1:4000', 'admin.example.com')).toBe(401);
  expect(await open('127.0.0.1:4000', 'admin.example.com, localhost')).toBe(401);
  expect(await open('127.0.0.1:4000', '')).toBe(401);
  vi.stubEnv('NODE_ENV', 'production');
  expect(await open('localhost:3000')).toBe(401);
});

test('เว็บลูกค้าเรียกคำสั่งหลังบ้านไม่ได้ และหลังบ้านต้องล็อกอินก่อน', async () => {
  for (const path of ['bookings', 'settings', 'activity', 'holidays'])
    expect((await app.request(`/api/${path}`)).status).toBe(404);
  expect((await publicApi.request('/admin/api/bookings')).status).toBe(404);
  expect((await app.request('/admin/api/bookings')).status).toBe(401);
});

test('ปฏิทินของเว็บลูกค้าไม่มีข้อมูลลูกค้า เหตุผลที่ปิด หรือเลขบัญชี', async () => {
  await admin('PATCH', '/settings', { bankAccountNumber: 'SECRET-ACCOUNT' });
  await admin('POST', '/closures', { from: '2030-01-01', to: '2030-01-01', reason: 'SECRET-WHY' });
  await admin('POST', '/bookings', {
    checkIn: '2030-01-02',
    checkOut: '2030-01-03',
    cabin: true,
    campGuests: 0,
    guestName: 'SECRET-NAME',
    phone: '0812345678',
  });
  const res = await guest('/calendar?from=2030-01-01&to=2030-01-31');
  expect(res.body.unavailable).toEqual(['2030-01-01', '2030-01-02']);
  const site = await guest('/site');
  expect(site.body.prices.cabinPrice).toBe(1000);
  expect(JSON.stringify(site.body)).not.toMatch(/SECRET/);
  expect(JSON.stringify(res.body)).not.toMatch(/SECRET|0812345678/);
  expect((await guest('/calendar?from=2030-01-01&to=2040-01-01')).status).toBe(400);
});
