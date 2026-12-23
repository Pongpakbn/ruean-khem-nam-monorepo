import { createMiddleware } from 'hono/factory';
import { createRemoteJWKSet, type JWTVerifyGetKey, jwtVerify } from 'jose';
import { AppError } from './http';

export type AdminEnv = { Variables: { user: string } };

const keys = new Map<string, JWTVerifyGetKey>();
function keysFor(issuer: string): JWTVerifyGetKey {
  let set = keys.get(issuer);
  if (!set) {
    set = createRemoteJWKSet(new URL('/cdn-cgi/access/certs', issuer));
    keys.set(issuer, set);
  }
  return set;
}

/**
 * ตรวจตั๋วล็อกอินของ Cloudflare Access ซ้ำอีกชั้น เผื่อมีใครเรียกถึงหลังบ้านโดยไม่ผ่านหน้าล็อกอิน
 * ไม่ได้ตั้งค่า Access = ไม่ให้เข้า ยกเว้นเปิดจากเครื่องตัวเองตอนรัน pnpm dev
 * เช็ก host ด้วย เผื่อมีใครต่อ tunnel มาที่ตัวพัฒนา และส่วนนี้ถูกตัดออกตอน build
 */
export const requireUser = createMiddleware<AdminEnv>(async (c, next) => {
  const { ACCESS_TEAM_DOMAIN: team, ACCESS_AUD: audience } = process.env;
  if (
    process.env.NODE_ENV === 'development' &&
    !team &&
    !audience &&
    /^(localhost|127\.0\.0\.1)(:\d+)?$/.test(c.req.header('host') ?? '')
  ) {
    c.set('user', 'dev@localhost');
    return next();
  }
  const token = c.req.header('cf-access-jwt-assertion');
  if (!team || !audience || !token) throw new AppError('unauthorized', 'ต้องล็อกอินก่อน');
  const issuer = `https://${team}`;
  const email = await jwtVerify(token, keysFor(issuer), {
    issuer,
    audience,
    algorithms: ['RS256'],
  }).then(
    ({ payload }) => payload.email,
    () => undefined,
  );
  if (typeof email !== 'string' || !email) throw new AppError('unauthorized', 'ต้องล็อกอินใหม่');
  c.set('user', email);
  return next();
});
