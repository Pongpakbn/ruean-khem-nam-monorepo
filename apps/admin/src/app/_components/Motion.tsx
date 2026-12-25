'use client';

import {
  type CSSProperties,
  type ReactNode,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';

interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
  radius: string;
}

/**
 * ครอบ SegmentedControl ให้แถบเลือกเลื่อนจากปุ่มเดิมไปปุ่มใหม่ (ท่าเดียวกับ vaultessed)
 * design system ระบายปุ่มที่เลือกในตัว globals.css ปิดสีนั้นเมื่อแถบนี้ขึ้นแล้ว
 * แถบไม่มีขอบตาม vaultessed สิ่งที่บอกว่าเลือกคือพื้นลอยกับตัวอักษรเข้มขึ้น
 */
export function SlidingPill({ children }: { children: ReactNode }) {
  const frame = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState<Box | null>(null);

  // วัดใหม่ทุก render เพราะปุ่มที่เลือก ตัวเลขบนปุ่ม หรือความกว้างอาจเปลี่ยน
  useLayoutEffect(() => {
    const root = frame.current;
    if (!root) return;
    const measure = () => {
      const active = root.querySelector('[data-state="on"]');
      if (!active) return setBox(null);
      const base = root.getBoundingClientRect();
      const on = active.getBoundingClientRect();
      const next: Box = {
        x: on.left - base.left,
        y: on.top - base.top,
        width: on.width,
        height: on.height,
        radius: getComputedStyle(active).borderRadius,
      };
      setBox((last) => (JSON.stringify(last) === JSON.stringify(next) ? last : next));
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(root);
    const track = root.querySelector('[data-slot="segmented-control"]');
    track?.addEventListener('scroll', measure, { passive: true });
    return () => {
      observer.disconnect();
      track?.removeEventListener('scroll', measure);
    };
  });

  return (
    <div
      ref={frame}
      data-sliding={box ? '' : undefined}
      className="relative flex min-w-0 max-w-full"
    >
      {/* อยู่ก่อน children ปุ่มที่ position: relative จึงวาดทับแถบโดยไม่ต้องตั้ง z-index */}
      {box && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute top-0 left-0 bg-surface-card shadow-raised transition-all duration-moderate ease-standard"
          style={{
            translate: `${box.x}px ${box.y}px`,
            width: box.width,
            height: box.height,
            borderRadius: box.radius,
          }}
        />
      )}
      {children}
    </div>
  );
}

const DIGITS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];

/** ตัวเลขหมุนขึ้นเหมือนมิเตอร์ ตอนเปิดหน้าและตอนค่าเปลี่ยน */
export function Rolling({ text }: { text: string }) {
  // วาดที่ 0 ก่อนหนึ่งเฟรม ครั้งแรกจะได้หมุนด้วย
  const [settled, setSettled] = useState(false);
  useEffect(() => {
    let frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(() => setSettled(true));
    });
    return () => cancelAnimationFrame(frame);
  }, []);
  // แยกเฉพาะตัวเลข ตัวอักษรไทยต้องอยู่ติดกัน ไม่งั้นสระกับวรรณยุกต์หลุด
  const parts = text.split(/(\d)/).filter(Boolean);
  return (
    <span>
      <span className="sr-only">{text}</span>
      <span aria-hidden="true" data-rolling="">
        {parts.map((part, i) => {
          // นับจากขวา หลักเดิมจะได้หมุนต่อแม้จำนวนหลักเพิ่ม
          const place = parts.length - i;
          if (!/^\d$/.test(part)) return <span key={`text${place}`}>{part}</span>;
          const style = { '--digit': settled ? part : 0, '--col': i } as CSSProperties;
          return (
            <span key={`digit${place}`} data-digit="">
              <span style={style}>
                {DIGITS.map((n) => (
                  <span key={n}>{n}</span>
                ))}
              </span>
            </span>
          );
        })}
      </span>
    </span>
  );
}
