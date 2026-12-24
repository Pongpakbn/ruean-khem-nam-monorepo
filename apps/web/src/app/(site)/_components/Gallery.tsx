'use client';

import { ChevronLeftIcon, ChevronRightIcon } from '@pongpakbn/icons';
import { IconButton } from '@pongpakbn/ui';
import type { SitePhoto } from '@rkn/shared';
import Image, { type StaticImageData } from 'next/image';
import { type KeyboardEvent, useEffect, useRef, useState } from 'react';
import bed from '../_img/bed.webp';
import cabin from '../_img/cabin.webp';
import front from '../_img/front.webp';
import lawn from '../_img/lawn.webp';
import terrace from '../_img/terrace.webp';

const PHOTOS: [StaticImageData, string][] = [
  [cabin, 'บ้านยกพื้นใต้ร่มปาล์ม'],
  [bed, 'ห้องนอน เตียงใหญ่ ทีวี หน้าต่างเห็นสวน'],
  [terrace, 'ระเบียงหลังบ้าน นั่งดูน้ำได้ทั้งวัน'],
  [lawn, 'สนามหญ้าข้างบ้านกับไฟราวริมน้ำ'],
  [front, 'ระเบียงหน้าบ้าน'],
];

const pad = (n: number) => String(n).padStart(2, '0');

/** ความกว้างที่แสดงจริง มือถือครอบเป็น 4:5 กว้าง 84vw คอมสูงไม่เกิน 560px */
const sizesOf = ({ width, height }: StaticImageData) => {
  const ratio = width / height;
  return `(max-width: 600px) ${Math.ceil(Math.max(84, 105 * ratio))}vw, ${Math.ceil(560 * ratio)}px`;
};

/** รูปบ้านพัก ต่อท้ายด้วยรูปที่อัปโหลดในหน้าตั้งค่า */
export function Gallery({ uploaded }: { uploaded: SitePhoto[] }) {
  const track = useRef<HTMLDivElement>(null);
  const total = PHOTOS.length + uploaded.length;
  // สุดแถบแล้วปุ่มฝั่งนั้นต้องกดไม่ได้ พร้อมเลขลำดับภาพปัจจุบัน
  const [nav, setNav] = useState({ start: true, end: false, current: 1 });

  const measure = () => {
    const el = track.current;
    if (!el) return;
    const start = el.scrollLeft < 4;
    const end = el.scrollLeft > el.scrollWidth - el.clientWidth - 4;
    const all = [...el.children] as HTMLElement[];
    const firstLeft = all[0]?.offsetLeft ?? 0;
    let closest = 0;
    let minGap = Number.POSITIVE_INFINITY;
    for (let i = 0; i < all.length; i++) {
      const gap = Math.abs((all[i]?.offsetLeft ?? 0) - firstLeft - el.scrollLeft);
      if (gap < minGap) {
        minGap = gap;
        closest = i;
      }
    }
    const current = closest + 1;
    setNav((old) =>
      old.start === start && old.end === end && old.current === current
        ? old
        : { start, end, current },
    );
  };

  useEffect(() => {
    if (!track.current) return;
    const observer = new ResizeObserver(measure);
    observer.observe(track.current);
    return () => observer.disconnect();
  }, []);

  const go = (by: number) => {
    const el = track.current;
    if (!el) return;
    // นับจากรูปแรก ไม่รวมขอบซ้ายของแถบ ให้ตรงกับ scrollLeft
    const all = [...el.children] as HTMLElement[];
    const lefts = all.map((c) => c.offsetLeft - (all[0]?.offsetLeft ?? 0));
    const gaps = lefts.map((left) => Math.abs(left - el.scrollLeft));
    const now = gaps.indexOf(Math.min(...gaps));
    const next = Math.max(0, Math.min(lefts.length - 1, now + by));
    el.scrollTo({ left: lefts[next] });
  };

  const keys = (e: KeyboardEvent) => {
    const by = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
    if (!by) return;
    e.preventDefault();
    go(by);
  };

  return (
    <div className="grid gap-stack-lg">
      {/* biome-ignore lint/a11y/useSemanticElements: แถบรูปที่เลื่อนได้ */}
      <div
        className="track wds-focus-ring"
        ref={track}
        role="group"
        // biome-ignore lint/a11y/noNoninteractiveTabindex: แถบที่เลื่อนได้ต้องเข้าถึงด้วยคีย์บอร์ด
        tabIndex={0}
        aria-label="ภาพบ้านพัก"
        onKeyDown={keys}
        onScroll={measure}
      >
        {PHOTOS.map(([image, text], i) => (
          <figure key={image.src}>
            <div className="frame">
              <Image src={image} alt={text} sizes={sizesOf(image)} />
            </div>
            <figcaption className="text-body-sm text-text-secondary">
              <span className="track-idx" aria-hidden="true">
                {pad(i + 1)}
              </span>
              <span>{text}</span>
            </figcaption>
          </figure>
        ))}
        {uploaded.map((p, i) => (
          <figure key={p.id}>
            <div className="frame">
              <img src={`/api/photos/${p.id}`} alt={p.caption || 'รูปที่พัก'} loading="lazy" />
            </div>
            <figcaption className="text-body-sm text-text-secondary">
              <span className="track-idx" aria-hidden="true">
                {pad(PHOTOS.length + i + 1)}
              </span>
              <span>{p.caption || 'ภาพบรรยากาศจากที่พัก'}</span>
            </figcaption>
          </figure>
        ))}
      </div>
      <div className="band flex flex-wrap items-center justify-between gap-inline-md">
        <p className="text-body-sm text-text-secondary">
          รูปถ่ายจากที่จริง · ใช้ AI ปรับแสงบางรูปให้เป็นช่วงเช้า
        </p>
        <div className="flex items-center gap-inline-md">
          <span className="wabi-en text-body-md text-text-muted tabular-nums" aria-live="polite">
            {pad(nav.current)} / {pad(total)}
          </span>
          <div className="flex gap-inline-sm">
            <IconButton
              variant="secondary"
              label="รูปก่อนหน้า"
              icon={<ChevronLeftIcon />}
              disabled={nav.start}
              onClick={() => go(-1)}
            />
            <IconButton
              variant="secondary"
              label="รูปถัดไป"
              icon={<ChevronRightIcon />}
              disabled={nav.end}
              onClick={() => go(1)}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
