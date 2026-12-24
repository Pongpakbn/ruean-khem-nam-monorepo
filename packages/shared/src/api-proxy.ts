/** ส่งต่อเท่าที่ API ใช้ หัวข้ออื่นที่ผู้เรียกแนบมาเองจะไม่ถึง API */
// cf-connecting-ip คือที่อยู่เน็ตของลูกค้า Cloudflare ใส่ทับให้เสมอ API ใช้จำกัดจำนวนครั้งที่จอง
const PASS = ['content-type', 'cf-access-jwt-assertion', 'cf-connecting-ip'];

/**
 * ส่งคำขอที่ /api ของเว็บต่อไปที่ apps/api หน้าจอกับ API จึงอยู่ที่อยู่เดียวกัน
 * แต่ละเว็บส่งได้เฉพาะคำสั่งฝั่งตัวเอง เว็บลูกค้าจึงเรียกคำสั่งหลังบ้านไม่ได้เลย
 */
export const proxyTo = (base: '/api' | '/admin/api') => (request: Request) =>
  forward(request, base);

async function forward(request: Request, base: string): Promise<Response> {
  const url = new URL(request.url);
  if (!/^\/api(\/|$)/.test(url.pathname)) return new Response(null, { status: 404 });
  const pathname = base + url.pathname.slice('/api'.length);
  const headers = new Headers();
  for (const name of PASS) {
    const value = request.headers.get(name);
    if (value) headers.set(name, value);
  }
  // บอก API ว่าผู้ใช้เปิดมาจากที่ไหนจริง ๆ ทางลัดไม่ต้องล็อกอินตอนพัฒนาใช้ค่านี้ตัดสิน
  headers.set('x-forwarded-host', request.headers.get('host') ?? '');
  try {
    const res = await fetch(
      `${process.env.API_URL || 'http://127.0.0.1:4000'}${pathname}${url.search}`,
      {
        method: request.method,
        headers,
        body: request.body,
        duplex: 'half',
        cache: 'no-store',
        redirect: 'manual',
        signal: AbortSignal.timeout(20_000),
      } as RequestInit,
    );
    const reply = new Headers({
      'content-type': res.headers.get('content-type') ?? 'application/json',
    });
    const cache = res.headers.get('cache-control');
    if (cache) reply.set('cache-control', cache);
    return new Response(res.body, { status: res.status, headers: reply });
  } catch (error) {
    console.error('ต่อ API ไม่ได้', error);
    return Response.json(
      { error: { code: 'internal', message: 'ระบบไม่ตอบ เช็กรายการล่าสุดก่อนลองใหม่' } },
      { status: 502 },
    );
  }
}
