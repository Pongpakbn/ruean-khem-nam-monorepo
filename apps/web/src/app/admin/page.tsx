'use client';

import {
  type BookingView,
  type TodayView,
  WATER_LABEL,
  WATER_LEVELS,
  type WaterLevel,
} from '@rkn/shared';
import Link from 'next/link';
import { useState } from 'react';
import { BookingRow, nextStep } from './_components/BookingRow';
import { ErrorText, Sheet, useToast, Waiting } from './_components/ui';
import { useReportWater, useToday } from './_lib/api';
import { actorName, baht, dateTime, longDate, useNow } from './_lib/format';

function WaterSheet({ water, onClose }: { water: TodayView['water']; onClose: () => void }) {
  const [level, setLevel] = useState<WaterLevel | null>(water?.level ?? null);
  const [note, setNote] = useState('');
  const report = useReportWater();
  const toast = useToast();
  return (
    <Sheet title="สภาพน้ำตอนนี้" onClose={onClose}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!level) return;
          report.mutate(
            { level, note },
            {
              onSuccess: () => {
                toast('อัปเดตสภาพน้ำแล้ว');
                onClose();
              },
            },
          );
        }}
      >
        <div className="chips">
          {WATER_LEVELS.map((l) => (
            <button key={l} type="button" aria-pressed={level === l} onClick={() => setLevel(l)}>
              {WATER_LABEL[l]}
            </button>
          ))}
        </div>
        <label className="field">
          โน้ต (ไม่ใส่ก็ได้)
          <input
            value={note}
            maxLength={200}
            placeholder="เช่น ฝนตกบนเขาเมื่อคืน"
            onChange={(e) => setNote(e.target.value)}
          />
        </label>
        <ErrorText>{report.error?.message}</ErrorText>
        <button type="submit" className="primary" disabled={!level || report.isPending}>
          บันทึก
        </button>
      </form>
    </Sheet>
  );
}

interface Todo {
  key: string;
  href: string;
  title: string;
  detail: string;
  /** เรื่องที่ต้องตามเงิน */
  money?: string;
}

function todosOf(t: TodayView, now: number): Todo[] {
  const of = (list: BookingView[], o: (b: BookingView) => Omit<Todo, 'key' | 'title' | 'href'>) =>
    list.map((b) => ({
      key: `${b.status}:${b.id}`,
      href: `/admin/bookings/${b.id}`,
      title: b.guestName,
      ...o(b),
    }));
  return [
    ...of(t.waiting, (b) => ({
      detail: nextStep(b, now),
      money: b.status === 'pending_review' ? 'รอตรวจสลิป' : 'รอมัดจำ',
    })),
    ...of(t.refunds, (b) => ({ detail: `คืน ${baht(b.refundDue ?? 0)}`, money: 'ต้องคืนเงิน' })),
    ...of(t.unpaid, (b) => ({ detail: `ขาด ${baht(b.balance)}`, money: 'เก็บเงินไม่ครบ' })),
    ...of(t.overdue, () => ({ detail: 'เลยวันเข้าพักแล้ว กดว่ามาหรือไม่มา' })),
    ...t.unchecked.map((b) => ({
      key: `check:${b.id}`,
      href: `/admin/bookings/${b.id}/check`,
      title: 'เช็กของหลังลูกค้าออก',
      detail: b.guestName,
    })),
    ...(t.low.length > 0
      ? [
          {
            key: 'low',
            href: '/admin/assets',
            title: `ของใกล้หมด ${t.low.length} อย่าง`,
            detail: t.low.map((i) => `${i.name} เหลือ ${i.quantity}`).join(', '),
          },
        ]
      : []),
    ...(t.repairs.length > 0
      ? [
          {
            key: 'repairs',
            href: '/admin/assets?tab=repairs',
            title: `งานซ่อมค้าง ${t.repairs.length} งาน`,
            detail: t.repairs.map((r) => r.title).join(', '),
          },
        ]
      : []),
    ...(t.missingBill
      ? [
          {
            key: 'bill',
            href: '/admin/money',
            title: 'ยังไม่ได้ลงค่าไฟ',
            detail: 'เกิน 1 เดือนแล้ว ตัวเลขกำไรจะสูงกว่าจริง',
          },
        ]
      : []),
  ];
}

export default function TodayPage() {
  const now = useNow();
  const today = useToday();
  const [reporting, setReporting] = useState(false);
  const t = today.data;
  if (!t)
    return (
      <main>
        <h1>วันนี้</h1>
        <Waiting error={today.error} retry={() => void today.refetch()} />
      </main>
    );
  const todos = todosOf(t, now);
  const groups = [
    ['เข้าวันนี้', t.arriving],
    ['ออกวันนี้', t.leaving],
    ['พักอยู่', t.staying],
    ['เข้าพรุ่งนี้', t.tomorrow],
  ] as const;
  const { month } = t;
  return (
    <main className="split today">
      <div>
        <div className="title">
          <h1>{longDate(t.date)}</h1>
          <Link className="button primary" href="/admin/bookings/new">
            เพิ่มการจอง
          </Link>
        </div>
        <section>
          <h2>ต้องทำ</h2>
          {todos.length > 0 ? (
            <ul className="list todos">
              {todos.map((d) => (
                <li key={d.key}>
                  <Link href={d.href}>
                    <span>
                      <b>{d.title}</b>
                      <small>{d.detail}</small>
                    </span>
                    {d.money && <span className="tag pending_deposit">{d.money}</span>}
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="muted">ไม่มีเรื่องค้าง</p>
          )}
        </section>
        {groups.map(([title, list]) =>
          list.length > 0 ? (
            <section key={title}>
              <h2>{title}</h2>
              <ul className="list">
                {list.map((b) => (
                  <BookingRow key={b.id} b={b} now={now} />
                ))}
              </ul>
            </section>
          ) : null,
        )}
        {groups.every(([, list]) => list.length === 0) && (
          <p className="muted">วันนี้และพรุ่งนี้ไม่มีคนเข้าพัก</p>
        )}
      </div>
      <div>
        <section className="group">
          <h2>สภาพน้ำ</h2>
          {t.water ? (
            <p>
              <b>{WATER_LABEL[t.water.level]}</b>
              {t.water.note && ` ${t.water.note}`}
              <small>
                {dateTime(t.water.at)} {actorName(t.water.actor)}
              </small>
            </p>
          ) : (
            <p className="muted">ยังไม่เคยอัปเดต</p>
          )}
          <button type="button" onClick={() => setReporting(true)}>
            อัปเดตสภาพน้ำ
          </button>
        </section>
        <section className="group">
          <h2>เดือนนี้</h2>
          <dl className="facts plain">
            <dt>คืนที่มีคนจอง</dt>
            <dd>
              {month.nightsBooked} จาก {month.nightsInMonth} คืน
            </dd>
            <dt>รับเงิน</dt>
            <dd>{baht(month.income)}</dd>
            <dt>จ่าย</dt>
            <dd>{baht(month.expense)}</dd>
            <dt>เหลือ</dt>
            <dd>
              <strong>{baht(month.profit)}</strong>
            </dd>
          </dl>
          <Link href="/admin/money">ดูเงินทั้งหมด</Link>
        </section>
      </div>
      {reporting && <WaterSheet water={t.water} onClose={() => setReporting(false)} />}
    </main>
  );
}
