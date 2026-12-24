'use client';

import { VolumeXIcon } from '@pongpakbn/icons';
import { Button } from '@pongpakbn/ui';
import { useEffect, useRef, useState } from 'react';
import { streamSound } from '../_lib/sound';

export function SiteNav() {
  const [solid, setSolid] = useState(false);
  const [sound, setSound] = useState(false);
  const nav = useRef<HTMLElement>(null);
  useEffect(() => {
    // ทึบเมื่อหัวเรื่องบนภาพเลื่อนมาถึงแถบ รอให้พ้นภาพก่อนแล้วตัวหนังสือจะซ้อนกัน
    const update = () => {
      const title = document.querySelector('.hero .title')?.getBoundingClientRect();
      setSolid(!title || title.top < (nav.current?.offsetHeight ?? 0));
    };
    update();
    window.addEventListener('scroll', update, { passive: true });
    window.addEventListener('resize', update);
    return () => {
      window.removeEventListener('scroll', update);
      window.removeEventListener('resize', update);
      streamSound(false);
    };
  }, []);
  return (
    <nav
      ref={nav}
      className="nav band flex items-center justify-between gap-inline-sm"
      data-solid={solid}
      // อยู่บนภาพเปิดใช้ชุดสีเข้ม ทึบแล้วใช้ธีมเดียวกับหน้า
      {...(!solid && { 'data-brand': 'default', 'data-theme': 'dark' })}
    >
      <a
        className="nav-brand wds-focus-ring inline-flex items-center gap-inline-sm rounded-control-sm whitespace-nowrap"
        href="#top"
      >
        <span className="nav-dot" aria-hidden="true" />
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
          iconStart={
            sound ? (
              <span className="sound-bars" aria-hidden="true">
                <i />
                <i />
                <i />
              </span>
            ) : (
              <VolumeXIcon size="sm" />
            )
          }
          onClick={() => {
            streamSound(!sound);
            setSound(!sound);
          }}
        >
          <span className="max-sm:sr-only">{sound ? 'กำลังฟังน้ำ' : 'เสียงน้ำ'}</span>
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
