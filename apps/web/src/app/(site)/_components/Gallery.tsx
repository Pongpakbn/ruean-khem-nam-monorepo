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

/** ความกว้างที่แสดงจริง มือถือครอบเป็น 4:5 กว้าง 86vw คอมสูงไม่เกิน 600px */
const sizesOf = ({ width, height }: StaticImageData) => {
  const ratio = width / height;
  return `(max-width: 600px) ${Math.ceil(Math.max(86, 107.5 * ratio))}vw, ${Math.ceil(600 * ratio)}px`;
};

/** รูปบ้านพัก ต่อท้ายด้วยรูปที่อัปโหลดในหน้าตั้งค่า */
export function Gallery({ uploaded }: { uploaded: SitePhoto[] }) {
  const track = useRef<HTMLDivElement>(null);
  // สุดแถบแล้วปุ่มฝั่งนั้นต้องกดไม่ได้
  const [edge, setEdge] = useState({ start: true, end: false });
  const measure = () => {
    const el = track.current;
    if (!el) return;
    const start = el.scrollLeft < 4;
    const end = el.scrollLeft > el.scrollWidth - el.clientWidth - 4;
    setEdge((old) => (old.start === start && old.end === end ? old : { start, end }));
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
    <div className="grid gap-stack-md">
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
        {PHOTOS.map(([image, text]) => (
          <figure key={image.src}>
            <Image src={image} alt={text} sizes={sizesOf(image)} />
            <figcaption className="pt-inset-sm text-body-sm text-text-secondary">{text}</figcaption>
          </figure>
        ))}
        {uploaded.map((p) => (
          <figure key={p.id}>
            <img src={`/api/photos/${p.id}`} alt={p.caption || 'รูปที่พัก'} loading="lazy" />
            {p.caption && (
              <figcaption className="pt-inset-sm text-body-sm text-text-secondary">
                {p.caption}
              </figcaption>
            )}
          </figure>
        ))}
      </div>
      <div className="band flex flex-wrap items-center justify-between gap-inline-md">
        <p className="text-body-sm text-text-secondary">
          รูปถ่ายจากที่จริง ใช้ AI ปรับแสงบางรูปให้เป็นช่วงเช้า
        </p>
        <div className="flex gap-inline-sm">
          <IconButton
            variant="secondary"
            label="รูปก่อนหน้า"
            icon={<ChevronLeftIcon />}
            disabled={edge.start}
            onClick={() => go(-1)}
          />
          <IconButton
            variant="secondary"
            label="รูปถัดไป"
            icon={<ChevronRightIcon />}
            disabled={edge.end}
            onClick={() => go(1)}
          />
        </div>
      </div>
    </div>
  );
}
