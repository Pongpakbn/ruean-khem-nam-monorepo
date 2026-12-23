import { exports } from 'cloudflare:workers';
import { expect, test } from 'vitest';

const api = exports as unknown as Record<'PublicApi' | 'AdminApi' | 'default', Fetcher>;

test('เว็บลูกค้าและหลังบ้านได้ API คนละชุด และต่อฐานข้อมูลได้', async () => {
  const a = await api.PublicApi.fetch(new Request('http://x/api/health'));
  const b = await api.AdminApi.fetch(new Request('http://x/api/health'));
  expect(await a.json()).toMatchObject({ ok: true, app: 'public' });
  expect(await b.json()).toMatchObject({ ok: true, app: 'admin' });
});

test('เรียก api ตรง ๆ ไม่ได้', async () => {
  expect((await api.default.fetch('http://x/api/health')).status).toBe(404);
});
