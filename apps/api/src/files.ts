import { bookings, expenses, files, items, notices, sitePhotos } from '@rkn/db/schema';
import { addDays, type SlipCheck, todayInThailand } from '@rkn/shared';
import { and, eq, lt, ne, notInArray, sql } from 'drizzle-orm';
import type { Context as HonoContext } from 'hono';
import type { Context } from './context.ts';
import { type Db, runBatch } from './db.ts';
import { AppError } from './http.ts';

export type FileKind = (typeof files.$inferSelect)['kind'];
export interface Image {
  mime: string;
  data: Buffer;
}

/** ลบรูปสลิปหลังลูกค้าออกกี่วัน */
export const KEEP_SLIP_DAYS = 90;

/** ดูจากเนื้อไฟล์จริง ไม่เชื่อชนิดที่ผู้ส่งบอก ไฟล์อื่นจึงปลอมเป็นรูปมาฝากไว้ไม่ได้ */
function sniff(b: Buffer): string | null {
  if (b.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]))) return 'image/jpeg';
  if (b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])))
    return 'image/png';
  if (b.toString('latin1', 0, 4) === 'RIFF' && b.toString('latin1', 8, 12) === 'WEBP')
    return 'image/webp';
  return null;
}

/** รูปส่งมาทั้งไฟล์ใน body ต้องระบุชนิดเป็นรูป เบราว์เซอร์จึงไม่ยอมให้เว็บอื่นส่งแทนผู้ใช้ */
export async function readImage(c: HonoContext): Promise<Image> {
  const data = Buffer.from(await c.req.arrayBuffer());
  const mime = sniff(data);
  if (!mime || !c.req.header('content-type')?.startsWith('image/'))
    throw new AppError('invalid', 'ใช้ได้เฉพาะรูป JPG PNG หรือ WebP');
  return { mime, data };
}

export const insertFile = (
  { db, user, now }: Context,
  o: Image & { id: string; kind: FileKind; bookingId?: string; slipCheck?: SlipCheck },
) => db.insert(files).values({ ...o, createdAt: now, createdBy: user });

export async function saveFile(ctx: Context, kind: Exclude<FileKind, 'slip'>, image: Image) {
  const id = crypto.randomUUID();
  await runBatch(ctx.db, [insertFile(ctx, { id, kind, ...image })]);
  return { id };
}

export async function sendFile(db: Db, id: string, cache: string, publicOnly = false) {
  const [file] = await db
    .select({ mime: files.mime, data: files.data })
    .from(files)
    .where(
      and(
        eq(files.id, id),
        publicOnly ? sql`exists (select 1 from site_photos where file_id = ${id})` : undefined,
      ),
    );
  if (!file) throw new AppError('not_found', 'ไม่พบรูปนี้');
  return new Response(new Uint8Array(file.data), {
    headers: { 'content-type': file.mime, 'cache-control': cache },
  });
}

/** ลบรูปสลิปที่เก็บครบกำหนด รูปที่อัปโหลดแล้วไม่ได้ใช้ และบันทึกการส่ง LINE เก่า */
export async function cleanUp(db: Db, now: number) {
  const day = 86_400_000;
  const used = (table: typeof expenses | typeof items | typeof sitePhotos) =>
    db.select({ id: table.fileId }).from(table).where(sql`${table.fileId} is not null`);
  await runBatch(db, [
    db.delete(files).where(
      and(
        eq(files.kind, 'slip'),
        sql`${files.bookingId} in (select ${bookings.id} from ${bookings}
            where ${bookings.checkOut} < ${addDays(todayInThailand(now), -KEEP_SLIP_DAYS)})`,
      ),
    ),
    db
      .delete(files)
      .where(
        and(
          ne(files.kind, 'slip'),
          lt(files.createdAt, now - day),
          notInArray(files.id, used(expenses)),
          notInArray(files.id, used(items)),
          notInArray(files.id, used(sitePhotos)),
        ),
      ),
    db.delete(notices).where(lt(notices.at, now - 60 * day)),
  ]);
}
