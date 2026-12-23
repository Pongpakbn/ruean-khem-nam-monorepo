import { createServer, type IncomingMessage } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, expect, test, vi } from 'vitest';
import { proxyTo } from './api-proxy.ts';

const toApi = proxyTo('/admin/api');

let last: { req: IncomingMessage; body: string };
const api = createServer(async (req, res) => {
  let body = '';
  for await (const chunk of req) body += chunk;
  last = { req, body };
  res.writeHead(409, { 'content-type': 'application/json', 'x-secret': '1' });
  res.end('{"error":{"code":"stale"}}');
});

beforeAll(async () => {
  await new Promise<void>((done) => api.listen(0, '127.0.0.1', done));
  vi.stubEnv('API_URL', `http://127.0.0.1:${(api.address() as AddressInfo).port}`);
});
afterAll(() => {
  vi.unstubAllEnvs();
  api.close();
});

test('ส่งที่อยู่ เนื้อหา และตั๋วล็อกอินครบ แล้วส่งคำตอบกลับตามจริง', async () => {
  const res = await toApi(
    new Request('http://x/api/bookings?q=%E0%B8%81&when=past', {
      method: 'POST',
      headers: { host: 'example.com', 'cf-access-jwt-assertion': 'jwt', cookie: 'a=1' },
      body: '{"name":"ก"}',
    }),
  );
  expect(last.req.method).toBe('POST');
  expect(last.req.url).toBe('/admin/api/bookings?q=%E0%B8%81&when=past');
  expect(last.body).toBe('{"name":"ก"}');
  expect(last.req.headers['cf-access-jwt-assertion']).toBe('jwt');
  expect(last.req.headers.cookie).toBeUndefined();
  expect(res.status).toBe(409);
  expect(await res.json()).toEqual({ error: { code: 'stale' } });
  expect(res.headers.get('x-secret')).toBeNull();
});

test('เว็บลูกค้าส่งถึงได้แค่คำสั่งของลูกค้า', async () => {
  for (const path of ['/api/bookings', '/api/admin/api/bookings', '/api/../admin/api/bookings']) {
    await proxyTo('/api')(new Request(`http://x${path}`));
    expect(last.req.url).toMatch(/^\/api\//);
  }
});

test('ผู้เรียกปลอมว่าเปิดจากเครื่องตัวเองไม่ได้', async () => {
  await toApi(
    new Request('http://x/api/health', {
      headers: { host: 'admin.example.com', 'x-forwarded-host': 'localhost' },
    }),
  );
  expect(last.req.headers['x-forwarded-host']).toBe('admin.example.com');
});

test('API ปิดอยู่ ตอบเป็นข้อความที่หน้าจอแสดงได้', async () => {
  vi.stubEnv('API_URL', 'http://127.0.0.1:1');
  vi.spyOn(console, 'error').mockImplementation(() => {});
  const res = await toApi(new Request('http://x/api/health'));
  expect(res.status).toBe(502);
  expect((await res.json()).error.message).toContain('ระบบไม่ตอบ');
});
