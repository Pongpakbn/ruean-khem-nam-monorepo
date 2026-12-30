import { sitePhotos } from '@rkn/db/schema';
import type { PublicSite, SitePhoto } from '@rkn/shared';
import { asc } from 'drizzle-orm';
import type { Context } from './context.ts';
import { type Db, loadSettings } from './db.ts';
import { webBookingFor } from './guest.ts';

export const listPhotos = (db: Db): Promise<SitePhoto[]> =>
  db
    .select({ id: sitePhotos.fileId, caption: sitePhotos.caption })
    .from(sitePhotos)
    .orderBy(asc(sitePhotos.position));

/** ข้อมูลบนเว็บลูกค้า เลือกส่งทีละค่า ไม่ส่งทั้งก้อน เพราะในตั้งค่ามีเลขบัญชี */
export async function publicSite(ctx: Pick<Context, 'db' | 'now'>): Promise<PublicSite> {
  const { db } = ctx;
  const [s, photos] = await Promise.all([loadSettings(db), listPhotos(db)]);
  return {
    headline: s.siteHeadline,
    intro: s.siteIntro,
    phone: s.sitePhone,
    line: s.siteLine,
    facebook: s.siteFacebook,
    tiktok: s.siteTiktok,
    map: s.siteMap,
    photos,
    prices: {
      cabinPrice: s.cabinPrice,
      campPrice: s.campPrice,
      campPeakMinimum: s.campPeakMinimum,
      extraBedPrice: s.extraBedPrice,
      commonFee: s.commonFee,
      depositAmount: s.depositAmount,
    },
    policy: { fullRefundDays: s.fullRefundDays, moveWithinMonths: s.moveWithinMonths },
    webBooking: await webBookingFor(ctx, s),
  };
}
