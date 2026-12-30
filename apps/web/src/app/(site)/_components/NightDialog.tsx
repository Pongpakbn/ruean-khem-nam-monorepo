'use client';

import {
  addDays,
  addMonths,
  baht,
  daysBetween,
  type NightRange,
  nightsOf,
  type PublicSite,
  WEB_MAX_NIGHTS,
  webCheckInRange,
} from '@rkn/shared';
import {
  Alert,
  Button,
  IconButton,
  Modal,
  ModalBody,
  ModalClose,
  ModalContent,
  ModalDescription,
  ModalFooter,
  ModalHeader,
  ModalTitle,
} from '@rkn/ui';
import { ChevronLeftIcon, ChevronRightIcon } from '@rkn/ui/icons';
import Link from 'next/link';
import { type PointerEvent, useEffect, useRef, useState } from 'react';
import { monthName, nightsText, shortDate } from '../_lib/dates';
import { monthOf } from '../_lib/month';
import { bookingHref, dragNights, tapNight } from '../_lib/stay';
import { Month } from './Month';

const nightAt = (el: Element | null) =>
  el?.closest<HTMLElement>('button[data-night]')?.dataset.night;

/** เลือกคืนที่จะพักบนปฏิทิน แตะคืนสุดท้ายหรือลากก็ได้ ก่อนไปหน้ากรอกข้อมูล */
export function NightDialog({
  night,
  today,
  monthData,
  load,
  prices,
  onClose,
  onCloseAutoFocus,
}: {
  /** คืนที่แตะบนหน้าแรก */
  night: string;
  today: string;
  /** คืนเต็มของเดือนนั้น undefined คือยังไม่ได้โหลด */
  monthData: (month: string) => ReadonlySet<string> | 'failed' | undefined;
  load: (month: string) => void;
  prices: PublicSite['prices'];
  onClose: () => void;
  onCloseAutoFocus: (event: Event) => void;
}) {
  const [month, setMonth] = useState(monthOf(night));
  const [chosen, setChosen] = useState<NightRange | null>({ from: night, to: night });
  const [tooLong, setTooLong] = useState(false);
  const [dragged, setDragged] = useState(false);
  const drag = useRef<{ anchor: string; over: string } | null>(null);
  const content = useRef<HTMLDivElement>(null);
  const { from, to } = webCheckInRange(today);
  /** คืนสุดท้ายที่พักต่อถึงได้ เลยวันเข้าพักวันสุดท้ายออกไปอีก */
  const last = addDays(to, WEB_MAX_NIGHTS - 1);

  /** ว่างเท่าที่รู้ เดือนที่ยังโหลดไม่ได้ไม่นับว่าว่าง */
  const free = (n: string) => {
    const known = monthData(monthOf(n));
    return known instanceof Set && !known.has(n);
  };

  // คืนปลายเดือนพักต่อไปเดือนถัดไปได้ โหลดไว้ล่วงหน้าจะได้เลือกได้เลย
  const next = addMonths(month, 1);
  const nextMissing = month < monthOf(last) && monthData(next) === undefined;
  useEffect(() => {
    if (nextMissing) load(next);
  }, [nextMissing, next, load]);

  // เปิดค้างไว้แล้วมีคนจองคืนที่เลือกไป ไม่ให้กดต่อด้วยคืนที่เต็มแล้ว
  const stillFree = !!chosen && nightsOf(chosen.from, addDays(chosen.to, 1)).every(free);
  const range = stillFree ? chosen : null;

  function choose(picked: NightRange | 'long' | null) {
    if (picked === 'long') return setTooLong(true);
    // คืนท้าย ๆ ใช้พักต่อได้อย่างเดียว เริ่มเข้าพักไม่ได้
    if (picked && (picked.from < from || picked.from > to)) return;
    setTooLong(false);
    setChosen(picked);
  }

  function down(e: PointerEvent) {
    // นิ้วที่สองไม่นับ จะได้ไม่แย่งการลากของนิ้วแรก
    if (!e.isPrimary) return;
    setDragged(false);
    const at = nightAt(e.target as Element);
    if (e.button === 0 && at) drag.current = { anchor: at, over: at };
  }
  function move(e: PointerEvent<HTMLDivElement>) {
    const d = drag.current;
    if (!d || !e.isPrimary) return;
    // ปล่อยเมาส์นอกปฏิทินก่อนจับตัวชี้ไว้ ไม่มีเหตุการณ์บอก กลับเข้ามาโดยไม่ได้กดต้องไม่ลากต่อ
    if (e.buttons === 0) {
      drag.current = null;
      return;
    }
    const at = nightAt(document.elementFromPoint(e.clientX, e.clientY));
    if (!at || at === d.over) return;
    d.over = at;
    // ปล่อยเมาส์นอกปฏิทินก็ยังรู้ว่าจบแล้ว
    e.currentTarget.setPointerCapture(e.pointerId);
    setDragged(true);
    const picked = dragNights(d.anchor, at, free);
    if (picked) choose(picked);
  }
  function up(e: PointerEvent) {
    if (!e.isPrimary) return;
    drag.current = null;
    // การกดที่ตามหลังการลากมาถึงก่อนรอบนี้ หลังจากนั้นต้องกดได้ตามปกติ รวมถึงกดด้วยโปรแกรมอ่านจอ
    setTimeout(() => setDragged(false));
  }

  const shown = monthData(month);
  const checkOut = range && addDays(range.to, 1);
  return (
    <Modal open onOpenChange={(open) => !open && onClose()}>
      <ModalContent
        ref={content}
        size="sm"
        onOpenAutoFocus={(e) => {
          e.preventDefault();
          content.current?.querySelector<HTMLElement>(`[data-night="${night}"]`)?.focus();
        }}
        onCloseAutoFocus={onCloseAutoFocus}
      >
        <ModalHeader>
          <ModalTitle>เลือกคืนที่พัก</ModalTitle>
          <ModalDescription>แตะคืนสุดท้ายหรือลาก ไม่เกิน {WEB_MAX_NIGHTS} คืน</ModalDescription>
        </ModalHeader>
        <ModalBody className="grid content-start gap-stack-sm">
          <div className="flex items-center justify-between gap-inline-sm">
            <IconButton
              size="sm"
              label="เดือนก่อน"
              icon={<ChevronLeftIcon />}
              disabled={month <= monthOf(from)}
              onClick={() => setMonth(addMonths(month, -1))}
            />
            <p className="text-label-lg" aria-live="polite">
              {monthName(month)}
            </p>
            <IconButton
              size="sm"
              label="เดือนถัดไป"
              icon={<ChevronRightIcon />}
              disabled={month >= monthOf(last)}
              onClick={() => setMonth(next)}
            />
          </div>
          {shown === 'failed' && (
            <Alert
              tone="danger"
              role="alert"
              title="โหลดวันว่างไม่ได้"
              action={
                <Button variant="secondary" size="sm" onClick={() => load(month)}>
                  ลองใหม่
                </Button>
              }
            />
          )}
          {/* touch-action อยู่ที่ปุ่มวัน ลากบนคืนว่างแล้วหน้าต่างจึงไม่เลื่อนตาม */}
          <div
            className="select-none"
            data-dragged={dragged || undefined}
            onPointerDown={down}
            onPointerMove={move}
            onPointerUp={up}
            onPointerCancel={up}
          >
            <Month
              compact
              month={month}
              today={today}
              full={shown instanceof Set ? shown : null}
              picked={range}
              press={(n) => {
                if (n < from || n > last || !free(n)) return undefined;
                const picked = tapNight(range, n, free);
                // คืนท้าย ๆ ใช้พักต่อได้อย่างเดียว กดแล้วจะไม่เกิดอะไรก็ไม่ให้เป็นปุ่ม
                if (picked && picked !== 'long' && picked.from > to) return undefined;
                return () => choose(picked);
              }}
            />
          </div>
          <p role="status" className="text-body-sm text-text-secondary empty:hidden">
            {tooLong
              ? `พักเกิน ${WEB_MAX_NIGHTS} คืน กรุณาโทรหาเรา`
              : nextMissing
                ? 'กำลังเช็กคืนถัดไป'
                : null}
          </p>
          <div aria-live="polite" className="border-t border-border-subtle pt-inset-sm">
            {range && checkOut ? (
              <dl className="grid grid-cols-3 gap-inline-sm text-center tabular-nums">
                {[
                  ['เข้า', shortDate(range.from)],
                  ['ออก', shortDate(checkOut)],
                  ['จำนวน', nightsText(range.from, checkOut)],
                ].map(([name, value]) => (
                  <div key={name}>
                    <dt className="text-caption text-text-secondary">{name}</dt>
                    <dd className="text-label-md">{value}</dd>
                  </div>
                ))}
              </dl>
            ) : (
              <p className="text-center text-label-md">แตะคืนที่จะเข้าพัก</p>
            )}
          </div>
          <p className="text-body-sm text-text-secondary">
            ราคาเริ่มต้นต่อคืน บ้านพัก {baht(prices.cabinPrice)} ลานกางเต็นท์คนละ {baht(prices.campPrice)}
            {prices.campPeakMinimum > prices.campPrice &&
              ` (กางเต็นท์อย่างเดียว คืนศุกร์ เสาร์ และวันหยุดเริ่มที่ ${baht(prices.campPeakMinimum)})`}
            {prices.commonFee > 0 && ` บวกค่าส่วนกลางคืนละ ${baht(prices.commonFee)} ต่อกลุ่ม`}
          </p>
        </ModalBody>
        <ModalFooter>
          <ModalClose asChild>
            <Button variant="secondary">ปิด</Button>
          </ModalClose>
          {range && checkOut ? (
            <Button asChild>
              <Link href={bookingHref(range.from, daysBetween(range.from, checkOut))}>
                จองวันที่เลือก
              </Link>
            </Button>
          ) : (
            <Button disabled>จองวันที่เลือก</Button>
          )}
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
}
