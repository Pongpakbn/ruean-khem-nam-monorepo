'use client';

import { Volume2Icon, VolumeXIcon } from '@pongpakbn/icons';
import { Button } from '@pongpakbn/ui';
import { useEffect, useState } from 'react';
import { streamSound } from '../_lib/sound';

export function SiteNav() {
  const [solid, setSolid] = useState(false);
  const [sound, setSound] = useState(false);
  useEffect(() => {
    const update = () => setSolid(window.scrollY > window.innerHeight * 0.8);
    update();
    window.addEventListener('scroll', update, { passive: true });
    return () => {
      window.removeEventListener('scroll', update);
      streamSound(false);
    };
  }, []);
  return (
    <nav
      className="nav band flex items-center justify-between gap-inline-sm"
      data-solid={solid}
      // อยู่บนภาพเปิดใช้ชุดสีเข้ม พ้นภาพแล้วใช้ธีมเดียวกับหน้า
      {...(!solid && { 'data-brand': 'default', 'data-theme': 'dark' })}
    >
      <a
        className="wds-focus-ring inline-flex items-center rounded-control-sm text-heading-sm whitespace-nowrap"
        href="#top"
      >
        เรือนเข็มน้ำ
      </a>
      <div className="flex items-center md:gap-inline-xs">
        <Button asChild variant="ghost" size="sm">
          <a href="#stay">บ้านพัก</a>
        </Button>
        <Button asChild variant="ghost" size="sm">
          <a href="#map">ผังที่พัก</a>
        </Button>
        <span className="hidden lg:contents">
          <Button asChild variant="ghost" size="sm">
            <a href="#go">การเดินทาง</a>
          </Button>
        </span>
        <Button
          variant="ghost"
          size="sm"
          aria-pressed={sound}
          iconStart={sound ? <Volume2Icon size="sm" /> : <VolumeXIcon size="sm" />}
          onClick={() => {
            streamSound(!sound);
            setSound(!sound);
          }}
        >
          <span className="max-sm:sr-only">เสียงน้ำ</span>
        </Button>
        <span className="hidden lg:contents">
          <Button asChild size="sm">
            <a href="#dates">ดูวันว่าง</a>
          </Button>
        </span>
      </div>
    </nav>
  );
}
