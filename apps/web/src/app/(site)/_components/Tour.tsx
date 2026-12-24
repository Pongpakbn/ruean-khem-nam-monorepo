'use client';

import { Button } from '@pongpakbn/ui';
import Image from 'next/image';
import { type KeyboardEvent, type PointerEvent, useEffect, useRef, useState } from 'react';
import drone from '../_img/drone.webp';
import { ZONES, type Zone, type ZoneId, type ZonePhoto } from '../_lib/place';

const zoneOf = (id: ZoneId) => ZONES.find((z) => z.id === id) as Zone;
const FIRST = zoneOf('path');
/** ภาพใหญ่กว่ากรอบเล็กน้อย ให้ลากมองรอบ ๆ ได้ */
const ZOOM = 1.1;
const clamp = (v: number) => Math.max(-1, Math.min(1, v));
const pad = (n: number) => String(n).padStart(2, '0');
const KEYS: Record<string, [number, number]> = {
  ArrowLeft: [90, 0],
  ArrowRight: [-90, 0],
  ArrowUp: [0, 60],
  ArrowDown: [0, -60],
};

/** ผังโซน กดจุดบนภาพหรือบนภาพมุมสูงเพื่อเดินไปโซนอื่น */
export function Tour() {
  const [zone, setZone] = useState(FIRST);
  // ภาพก่อนหน้ารออยู่ข้างล่างจนภาพใหม่ไหลมาทับ
  const [layers, setLayers] = useState([{ id: 0, photo: FIRST.photos[0], shown: true }]);
  const view = useRef<HTMLDivElement>(null);
  const pan = useRef({ x: 0, y: 0 });
  const drag = useRef<{ x: number; y: number } | null>(null);
  const top = layers.at(-1) as (typeof layers)[number];

  const place = (el: HTMLElement) => {
    if (!view.current) return;
    const { clientWidth: W, clientHeight: H } = view.current;
    const ratio = Number(el.dataset.ratio);
    const w = Math.max(W, H * ratio) * ZOOM;
    const h = w / ratio;
    const x = ((W - w) / 2) * (1 + pan.current.x);
    const y = ((H - h) / 2) * (1 + pan.current.y);
    Object.assign(el.style, {
      width: `${w}px`,
      height: `${h}px`,
      transform: `translate(${x}px, ${y}px)`,
    });
    // ป้ายที่ชิดขอบจอเลื่อนเข้ามาให้อ่านครบ จุดที่อยู่นอกภาพซ่อนไว้
    for (const spot of el.querySelectorAll<HTMLElement>('.spot')) {
      const at = x + (Number.parseFloat(spot.style.left) / 100) * w;
      const room = spot.offsetWidth / 2 + 12;
      const shift = Math.max(room, Math.min(W - room, at)) - at;
      spot.style.setProperty('--shift', `${shift}px`);
      spot.style.visibility = at < 0 || at > W ? 'hidden' : '';
    }
  };
  const layerElements = () => [...(view.current?.querySelectorAll<HTMLElement>('.lay') ?? [])];

  useEffect(() => {
    if (!view.current) return;
    const observer = new ResizeObserver(() => layerElements().forEach(place));
    observer.observe(view.current);
    return () => observer.disconnect();
  }, []);

  const show = (next: Zone, photo: ZonePhoto = next.photos[0]) => {
    setZone(next);
    if (photo !== top.photo)
      setLayers([...layers.slice(-1), { id: top.id + 1, photo, shown: false }]);
  };
  const step = (by: number) =>
    show(ZONES[(ZONES.indexOf(zone) + by + ZONES.length) % ZONES.length] as Zone);

  const nudge = (dx: number, dy: number) => {
    const el = layerElements().at(-1);
    if (!el || !view.current) return;
    const spare = (inner: number, outer: number) => Math.max(inner - outer, 1);
    pan.current = {
      x: clamp(pan.current.x - (dx * 2) / spare(el.offsetWidth, view.current.clientWidth)),
      y: clamp(pan.current.y - (dy * 2) / spare(el.offsetHeight, view.current.clientHeight)),
    };
    place(el);
  };
  const down = (e: PointerEvent<HTMLDivElement>) => {
    if ((e.target as Element).closest('button')) return;
    drag.current = { x: e.clientX, y: e.clientY };
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const move = (e: PointerEvent) => {
    if (!drag.current) return;
    nudge(e.clientX - drag.current.x, e.clientY - drag.current.y);
    drag.current = { x: e.clientX, y: e.clientY };
  };
  const stop = () => {
    drag.current = null;
  };
  const keys = (e: KeyboardEvent) => {
    const by = KEYS[e.key];
    if (!by || e.target !== e.currentTarget) return;
    e.preventDefault();
    nudge(...by);
  };

  const zoneIndex = ZONES.indexOf(zone) + 1;

  return (
    <section className="tour" id="map" aria-label="ผังที่พัก" data-brand="default" data-theme="dark">
      {/* biome-ignore lint/a11y/useSemanticElements: ไม่มีแท็ก HTML สำหรับกรอบภาพที่ลากได้ */}
      <div
        className="view"
        ref={view}
        role="group"
        // biome-ignore lint/a11y/noNoninteractiveTabindex: กดลูกศรเพื่อมองรอบ ๆ ได้เหมือนการลาก
        tabIndex={0}
        aria-label={`ภาพ ${zone.name} ลากหรือกดลูกศรเพื่อมองรอบ ๆ`}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={stop}
        onPointerCancel={stop}
        onKeyDown={keys}
      >
        {layers.map(({ id, photo, shown }) => (
          <div className="wrap" key={id} data-shown={shown}>
            <div
              className="lay"
              data-ratio={photo.image.width / photo.image.height}
              ref={(el) => {
                if (el && !el.style.width) {
                  pan.current = { x: 0, y: 0 };
                  place(el);
                }
              }}
            >
              <Image
                src={photo.image}
                alt={photo.alt}
                sizes={`max(110vw, ${Math.round((110 * photo.image.width) / photo.image.height)}vh)`}
                draggable={false}
                loading={id === 0 ? 'lazy' : 'eager'}
                onLoad={() =>
                  setLayers((all) => all.map((l) => (l.id === id ? { ...l, shown: true } : l)))
                }
              />
              {id === top.id &&
                photo.spots.map(([to, x, y]) => (
                  <Button
                    variant="secondary"
                    size="sm"
                    className="spot"
                    key={to}
                    style={{ left: `${x}%`, top: `${y}%` }}
                    onClick={() => show(zoneOf(to))}
                  >
                    <i />
                    {zoneOf(to).name}
                  </Button>
                ))}
            </div>
          </div>
        ))}
      </div>
      <div className="mini">
        <div className="mini-map">
          <Image src={drone} alt="ภาพถ่ายมุมสูงของที่พัก" sizes="350px" />
          {ZONES.map((z, i) => (
            <button
              type="button"
              key={z.id}
              style={{ left: `${z.pin[0]}%`, top: `${z.pin[1]}%` }}
              aria-pressed={z === zone}
              aria-label={z.name}
              title={z.name}
              className="wds-focus-ring rounded-pill"
              onClick={() => show(z)}
            >
              <b className="text-label-md">{i + 1}</b>
            </button>
          ))}
        </div>
        <p className="mini-label">
          <span>ผังมุมสูง</span>
          <span className="wabi-en tabular-nums">
            {pad(zoneIndex)} / {pad(ZONES.length)}
          </span>
        </p>
      </div>
      <div className="cap grid gap-stack-md">
        <div className="grid gap-stack-xs">
          <p className="wabi-eyebrow">
            <span className="wabi-num">05</span>
            <span lang="en">The Grounds</span>
          </p>
          <h2 className="wabi-title">{zone.name}</h2>
          <p className="max-w-prose text-text-secondary">{zone.text}</p>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-inline-lg">
          {zone.photos.length > 1 && (
            <fieldset className="thumbs flex gap-inline-sm" aria-label="ภาพในโซนนี้">
              {zone.photos.map((p, i) => (
                <button
                  type="button"
                  className="wds-focus-ring"
                  key={p.image.src}
                  aria-pressed={p === top.photo}
                  aria-label={`ภาพที่ ${i + 1}`}
                  onClick={() => show(zone, p)}
                >
                  <Image src={p.image} alt="" sizes="64px" />
                </button>
              ))}
            </fieldset>
          )}
          <div className="flex gap-inline-sm md:ms-auto">
            <Button variant="secondary" onClick={() => step(-1)}>
              จุดก่อนหน้า
            </Button>
            <Button onClick={() => step(1)}>จุดถัดไป</Button>
          </div>
        </div>
        <p className="text-body-sm text-text-secondary">ลากภาพเพื่อมองรอบ ๆ หรือแตะจุดบนผังมุมสูง</p>
      </div>
    </section>
  );
}
