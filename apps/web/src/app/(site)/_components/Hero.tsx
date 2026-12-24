'use client';

import { MoonIcon, SunIcon } from '@pongpakbn/icons';
import { SegmentedControl } from '@pongpakbn/ui';
import type { StaticImageData } from 'next/image';
import { type PointerEvent, type ReactNode, useEffect, useRef, useState } from 'react';
import morning1672 from '../_img/morning-1672.webp';
import morning2400 from '../_img/morning-2400.webp';
import night1600 from '../_img/night-1600.webp';
import night2400 from '../_img/night-2400.webp';
import night3200 from '../_img/night-3200.webp';
import tall941 from '../_img/night-tall-941.webp';
import tall1412 from '../_img/night-tall-1412.webp';

type Light = 'morning' | 'night';
const LIGHTS = [
  { value: 'morning' as const, label: 'ยามเช้า', icon: <SunIcon size="sm" /> },
  { value: 'night' as const, label: 'ยามค่ำ', icon: <MoonIcon size="sm" /> },
];
const srcSet = (...images: StaticImageData[]) =>
  images.map((i) => `${i.src} ${i.width}w`).join(', ');

/** ภาพค่ำซ้อนอยู่บนภาพเช้า พร้อมหมอกบางเหนือลำธารและระยะลึกเบา ๆ ตามเมาส์บนคอม */
export function Hero({ children }: { children: ReactNode }) {
  const [light, setLight] = useState<Light>('morning');
  // โหลดภาพค่ำเมื่อกดดูเท่านั้น
  const [night, setNight] = useState<'none' | 'loading' | 'ready'>('none');
  const headerRef = useRef<HTMLElement>(null);
  const frameRef = useRef(0);
  const canHover = useRef(false);

  useEffect(() => {
    canHover.current =
      window.matchMedia('(pointer: fine)').matches &&
      !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    return () => cancelAnimationFrame(frameRef.current);
  }, []);

  const onMove = (e: PointerEvent<HTMLElement>) => {
    if (!canHover.current || !headerRef.current) return;
    const rect = headerRef.current.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width - 0.5) * 2;
    const y = ((e.clientY - rect.top) / rect.height - 0.5) * 2;
    cancelAnimationFrame(frameRef.current);
    frameRef.current = requestAnimationFrame(() => {
      headerRef.current?.style.setProperty('--hx', x.toFixed(3));
      headerRef.current?.style.setProperty('--hy', y.toFixed(3));
    });
  };

  const onLeave = () => {
    if (!canHover.current || !headerRef.current) return;
    cancelAnimationFrame(frameRef.current);
    headerRef.current.style.setProperty('--hx', '0');
    headerRef.current.style.setProperty('--hy', '0');
  };

  const nightActive = light === 'night' && night === 'ready';

  return (
    <header
      ref={headerRef}
      className="hero"
      id="top"
      data-brand="default"
      data-theme="dark"
      data-light={nightActive ? 'night' : 'morning'}
      onPointerMove={onMove}
      onPointerLeave={onLeave}
    >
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
              className={nightActive ? 'night on' : 'night'}
              src={night1600.src}
              srcSet={srcSet(night1600, night2400, night3200)}
              sizes="max(100vw, 178vh)"
              alt="ภาพจำลองบ้านพักหลังคาส้มริมลำธารยามค่ำ เปิดไฟในบ้านและไฟราวใต้ต้นปาล์ม"
              onLoad={() => setNight('ready')}
            />
          </picture>
        )}
      </div>

      {/* ม่านหมอกอ่อนเหนือลำธาร และแสงไฟราวอุ่นตอนค่ำ */}
      <div className="hero-atmosphere" aria-hidden="true">
        <div className="hero-mist" />
        <div className="hero-mist hero-mist-far" />
        <div className="hero-lantern" />
      </div>

      <div className="foot grid gap-stack-xl">
        <div className="title grid max-w-prose gap-stack-sm">{children}</div>
        <div className="flex flex-wrap items-end justify-between gap-inline-lg gap-y-stack-md">
          <div className="flex flex-wrap items-center gap-inline-md">
            <div className="hero-switch">
              <SegmentedControl<Light>
                aria-label="เลือกช่วงเวลา"
                pill
                options={LIGHTS}
                value={light}
                onValueChange={(id) => {
                  if (id === 'night' && night === 'none') setNight('loading');
                  setLight(id);
                }}
              />
            </div>
            <p className="text-body-sm text-text-secondary">
              ภาพจำลองบรรยากาศ · รูปถัดไปถ่ายจากสถานที่จริง
            </p>
          </div>
          <a href="#intro" className="hero-scroll wds-focus-ring rounded-control-sm">
            <span>เลื่อนลง</span>
            <span className="hero-scroll-line" aria-hidden="true" />
          </a>
        </div>
      </div>
    </header>
  );
}
