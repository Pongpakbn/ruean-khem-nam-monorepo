import { sitePhotos } from '@rkn/db/schema';
import type { SitePhoto } from '@rkn/shared';
import { asc } from 'drizzle-orm';
import { type Db, loadSettings } from './db.ts';
import { latestWater } from './today.ts';

export const listPhotos = (db: Db): Promise<SitePhoto[]> =>
  db
    .select({ id: sitePhotos.fileId, caption: sitePhotos.caption })
    .from(sitePhotos)
    .orderBy(asc(sitePhotos.position));

/** ข้อมูลบนเว็บลูกค้า เลือกส่งทีละค่า ไม่ส่งทั้งก้อน เพราะในตั้งค่ามีเลขบัญชี */
export async function publicSite(db: Db) {
  const [s, photos, water] = await Promise.all([loadSettings(db), listPhotos(db), latestWater(db)]);
  return {
    headline: s.siteHeadline,
    intro: s.siteIntro,
    phone: s.sitePhone,
    line: s.siteLine,
    facebook: s.siteFacebook,
    tiktok: s.siteTiktok,
    map: s.siteMap,
    photos,
    water: water && { level: water.level, note: water.note, at: water.at },
  };
}
