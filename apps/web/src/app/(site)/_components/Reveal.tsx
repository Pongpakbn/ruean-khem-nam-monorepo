'use client';

import { type CSSProperties, type ReactNode, useEffect, useRef, useState } from 'react';

type Mode = 'rise' | 'shutter';

/** เปิดภาพหรือข้อความอย่างช้า ๆ เมื่อเลื่อนเข้ามาในสายตา ไม่มีไลบรารีเพิ่ม */
export function Reveal({
  children,
  mode = 'rise',
  delay = 0,
  className = '',
}: {
  children: ReactNode;
  mode?: Mode;
  delay?: number;
  className?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  // เริ่มแสดงผลไว้ก่อนระหว่าง SSR และเมื่อไม่มี JS
  const [state, setState] = useState<'shown' | 'hidden'>('shown');

  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    // ถ้าอยู่ในจอแล้วไม่ต้องซ่อน
    const rect = el.getBoundingClientRect();
    if (rect.top < window.innerHeight * 0.96) return;

    setState('hidden');
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setState('shown');
          observer.disconnect();
        }
      },
      { threshold: 0.12, rootMargin: '0px 0px -5% 0px' },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const style = delay ? ({ '--reveal-delay': `${delay}ms` } as CSSProperties) : undefined;
  return (
    <div
      ref={ref}
      className={`reveal ${className}`.trim()}
      data-mode={mode}
      data-state={state}
      style={style}
    >
      {children}
    </div>
  );
}
