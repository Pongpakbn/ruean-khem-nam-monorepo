/** ส่งต่อเท่าที่ API ใช้ หัวข้ออื่นที่ผู้เรียกแนบมาเองจะไม่ถึง API */
const PASS = ['content-type', 'cf-access-jwt-assertion'];

/**
 * ส่งคำขอต่อไปที่ apps/api หน้าจอกับ API จึงอยู่ที่อยู่เดียวกัน
 * และล็อก /admin ด้วย Cloudflare Access กฎเดียวได้ทั้งคู่
 */
export async function toApi(request: Request): Promise<Response> {
  const { pathname, search } = new URL(request.url);
  const headers = new Headers();
  for (const name of PASS) {
    const value = request.headers.get(name);
    if (value) headers.set(name, value);
  }
  // บอก API ว่าผู้ใช้เปิดมาจากที่ไหนจริง ๆ ทางลัดไม่ต้องล็อกอินตอนพัฒนาใช้ค่านี้ตัดสิน
  headers.set('x-forwarded-host', request.headers.get('host') ?? '');
  try {
    const res = await fetch(
      `${process.env.API_URL || 'http://127.0.0.1:4000'}${pathname}${search}`,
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
