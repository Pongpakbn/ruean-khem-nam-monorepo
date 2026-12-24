import { exportJWK, generateKeyPair, SignJWT } from 'jose';
import { vi } from 'vitest';
import { adminApi } from '../src/admin.ts';
import { publicApi } from '../src/public.ts';

const ISSUER = 'https://test.cloudflareaccess.com';
const { publicKey, privateKey } = await generateKeyPair('RS256');
const other = await generateKeyPair('RS256');
const jwk = { ...(await exportJWK(publicKey)), kid: 'k1', alg: 'RS256' };

// ชุดกุญแจของ Cloudflare Access จำลอง คำขออื่นออกเน็ตไม่ได้
/** ข้อความที่ส่งไป LINE จำลอง */
export const line = {
  sent: [] as { to: string; text: string; auth: string | null }[],
  status: 200,
  /** ผู้รับที่ LINE ไม่ยอมส่งให้ */
  broken: '',
};

vi.stubGlobal('fetch', async (input: RequestInfo | URL, init?: RequestInit) => {
  const url = input instanceof Request ? input.url : String(input);
  if (url === `${ISSUER}/cdn-cgi/access/certs`) return Response.json({ keys: [jwk] });
  if (url === 'https://api.line.me/v2/bot/message/push') {
    const { to, messages } = JSON.parse(String(init?.body));
    if (to === line.broken) return Response.json({}, { status: 400 });
    if (line.status === 200) {
      const auth = new Headers(init?.headers).get('authorization');
      line.sent.push({ to, text: messages[0].text, auth });
    }
    return Response.json({}, { status: line.status });
  }
  if (url === 'https://challenges.cloudflare.com/turnstile/v0/siteverify')
    return Response.json({ success: JSON.parse(String(init?.body)).response === 'human' });
  throw new Error(`เทสต์เรียกออกเน็ต: ${url}`);
});

export const token = (
  o: {
    email?: string;
    audience?: string;
    issuer?: string;
    expires?: string;
    forged?: boolean;
  } = {},
) =>
  new SignJWT({ email: o.email ?? 'a@example.com' })
    .setProtectedHeader({ alg: 'RS256', kid: 'k1' })
    .setIssuer(o.issuer ?? ISSUER)
    .setAudience(o.audience ?? 'test-audience')
    .setIssuedAt()
    .setExpirationTime(o.expires ?? '1h')
    .sign(o.forged ? other.privateKey : privateKey);

// biome-ignore lint/suspicious/noExplicitAny: เทสต์อ่านค่าจาก JSON ตรง ๆ
type Reply = { status: number; body: any };

const read = async (res: Response): Promise<Reply> => ({
  status: res.status,
  body: await res.json(),
});

export async function admin(
  method: string,
  path: string,
  json?: unknown,
  auth: string | null = null,
): Promise<Reply> {
  const headers = new Headers({ 'cf-access-jwt-assertion': auth ?? (await token()) });
  if (json !== undefined) headers.set('content-type', 'application/json');
  return read(
    await adminApi.request(`/admin/api${path}`, {
      method,
      headers,
      body: json === undefined ? undefined : JSON.stringify(json),
    }),
  );
}

/** ส่งรูป แปลงผลเหมือน admin */
export async function upload(path: string, data: Uint8Array, type = 'image/jpeg'): Promise<Reply> {
  return read(
    await adminApi.request(`/admin/api${path}`, {
      method: 'POST',
      headers: { 'cf-access-jwt-assertion': await token(), 'content-type': type },
      body: new Uint8Array(data),
    }),
  );
}
export const download = async (path: string) =>
  adminApi.request(`/admin/api${path}`, {
    headers: { 'cf-access-jwt-assertion': await token() },
  });

export const guest = async (path: string, init?: RequestInit) =>
  read(await publicApi.request(`/api${path}`, init));

export const booking = (o: object = {}) => ({
  checkIn: '2027-01-20',
  checkOut: '2027-01-21',
  cabin: true,
  campGuests: 0,
  guestName: 'ลูกค้า ก',
  phone: '081-234-5678',
  ...o,
});

/** สร้างการจองที่ต้องสำเร็จ */
export async function book(o: object = {}) {
  const res = await admin('POST', '/bookings', booking(o));
  if (res.status !== 201) throw new Error(JSON.stringify(res));
  return res.body;
}

export const act = (b: { id: string; version: number }, action: string, o: object = {}) =>
  admin('POST', `/bookings/${b.id}/actions`, { action, version: b.version, ...o });

/** ทำและต้องสำเร็จ */
export async function mustAct(b: { id: string; version: number }, action: string, o: object = {}) {
  const res = await act(b, action, o);
  if (res.status !== 200) throw new Error(JSON.stringify(res));
  return res.body;
}

export const unavailable = async () =>
  (await guest('/calendar?from=2027-01-01&to=2027-06-30')).body.unavailable as string[];
