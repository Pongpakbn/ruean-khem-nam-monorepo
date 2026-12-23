'use client';

import { MoonIcon, SunIcon } from '@pongpakbn/icons';
import { SegmentedControl } from '@pongpakbn/ui';
import type { StaticImageData } from 'next/image';
import { type ReactNode, useState } from 'react';
import morning1672 from '../_img/morning-1672.webp';
import morning2400 from '../_img/morning-2400.webp';
import night1600 from '../_img/night-1600.webp';
import night2400 from '../_img/night-2400.webp';
import night3200 from '../_img/night-3200.webp';
import tall941 from '../_img/night-tall-941.webp';
import tall1412 from '../_img/night-tall-1412.webp';

type Light = 'morning' | 'night';
const LIGHTS = [
  { value: 'morning' as const, label: 'เช้า', icon: <SunIcon size="sm" /> },
  { value: 'night' as const, label: 'ค่ำ', icon: <MoonIcon size="sm" /> },
];
const srcSet = (...images: StaticImageData[]) =>
  images.map((i) => `${i.src} ${i.width}w`).join(', ');

/** ภาพค่ำซ้อนอยู่บนภาพเช้า เปลี่ยนช่วงเวลาด้วยการเฟดภาพค่ำอย่างเดียว */
export function Hero({ children }: { children: ReactNode }) {
  const [light, setLight] = useState<Light>('morning');
  // โหลดภาพค่ำเมื่อกดดูเท่านั้น
  const [night, setNight] = useState<'none' | 'loading' | 'ready'>('none');
  return (
    <header className="hero" id="top" data-brand="default" data-theme="dark">
      <div className="scene">
        <img
          className="on"
          src={morning1672.src}
          srcSet={srcSet(morning1672, morning2400)}
          sizes="max(100vw, 178vh)"
          fetchPriority="high"
          alt="ภาพจำลองบ้านพักหลังคาส้มริมลำธารยามเช้า มีทางเดินหินเลียบน้ำ"
        />
        {night !== 'none' && (
          <picture>
            <source
              media="(max-aspect-ratio: 4/5)"
              srcSet={srcSet(tall941, tall1412)}
              sizes="max(100vw, 57vh)"
            />
            <img
              className={light === 'night' && night === 'ready' ? 'night on' : 'night'}
              src={night1600.src}
              srcSet={srcSet(night1600, night2400, night3200)}
              sizes="max(100vw, 178vh)"
              alt="ภาพจำลองบ้านพักหลังคาส้มริมลำธารยามค่ำ เปิดไฟในบ้านและไฟราวใต้ต้นปาล์ม"
              onLoad={() => setNight('ready')}
            />
          </picture>
        )}
      </div>
      <div className="foot grid gap-stack-xl">
        <div className="title grid gap-stack-sm">{children}</div>
        <div className="flex flex-wrap items-center justify-between gap-inline-md">
          <SegmentedControl<Light>
            aria-label="เลือกช่วงเวลา"
            options={LIGHTS}
            value={light}
            onValueChange={(id) => {
              if (id === 'night' && night === 'none') setNight('loading');
              setLight(id);
            }}
          />
          <p className="text-body-sm">ภาพจำลอง รูปถัดไปถ่ายจากที่จริง</p>
        </div>
      </div>
    </header>
  );
}
