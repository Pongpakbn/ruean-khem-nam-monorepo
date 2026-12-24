'use client';

import { CheckIcon, CopyIcon } from '@pongpakbn/icons';
import {
  Alert,
  type AlertTone,
  Button,
  Field,
  FileDropzone,
  SectionCard,
  Spinner,
} from '@pongpakbn/ui';
import { baht, describePeople, describeStay, type GuestBooking } from '@rkn/shared';
import { ApiError, messageOf, request } from '@rkn/shared/client';
import { shrink } from '@rkn/shared/image';
import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Phones } from '../../_components/Phones';
import { longDate, nightsText } from '../../_lib/dates';
import { forgetBooking, saveBooking } from '../../_lib/saved';

/** ใหญ่กว่ารูปทั่วไป เพราะย่อเล็กไปแล้วอ่าน QR บนสลิปไม่ออก */
const SLIP_SIZE = 2400;
const SLIP_QUALITY = 0.9;
/** ที่บ้านกดยืนยันหรือให้แนบใหม่ได้ตลอด หน้าที่เปิดค้างไว้ต้องเปลี่ยนตาม */
const REFRESH_EVERY = 15_000;

interface Message {
  tone: AlertTone;
  title: string;
  text: string;
}

function messageFor(b: GuestBooking): Message {
  switch (b.state) {
    case 'awaiting_transfer':
      return {
        tone: 'info',
        title: 'กันวันไว้ให้แล้ว โอนมัดจำและแนบสลิป',
        text: 'แนบสลิปก่อนหมดเวลา ไม่อย่างนั้นวันจะกลับมาว่างให้คนอื่นจอง',
      };
    case 'slip_rejected':
      return {
        tone: 'warning',
        title: 'สลิปที่แนบมาไม่ถูกต้อง แนบใบใหม่',
        text: 'เราตรวจแล้วไม่พบเงินตามสลิปเดิม แนบใบที่ถูกก่อนหมดเวลา หรือโทรหาเรา',
      };
    case 'awaiting_confirmation':
      return {
        tone: 'warning',
        title: 'ได้รับสลิปแล้ว รอที่บ้านยืนยัน',
        text: 'ระบบอ่าน QR บนสลิปจากรูปนี้ไม่ได้ เรากันวันไว้ให้และจะตรวจเอง ถ้ามีรูปสลิปที่ชัดกว่านี้ แนบเพิ่มได้',
      };
    case 'booked':
      return {
        tone: 'success',
        title: 'จองสำเร็จ',
        text: 'ที่บ้านจะตรวจยอดโอนภายหลัง ถ้าไม่พบเงินจะโทรหา และอาจต้องยกเลิกการจอง',
      };
    case 'cancelled':
      return {
        tone: 'danger',
        title: 'การจองนี้ยกเลิกแล้ว',
        text: 'ถ้าโอนเงินมาแล้วหรือมีข้อสงสัย โทรหาเรา',
      };
    case 'expired':
      return expiredMessage(b);
  }
}

function expiredMessage(b: GuestBooking): Message {
  if (b.lateSlip)
    return {
      tone: 'warning',
      title: 'ได้รับสลิปแล้ว แต่กันวันเดิมให้ไม่ได้',
      text: 'สลิปมาหลังหมดเวลา โทรหาเราเพื่อย้ายวันหรือรับเงินคืน',
    };
  if (b.datesStillFree)
    return {
      tone: 'warning',
      title: 'หมดเวลาแล้ว แต่วันยังว่างอยู่',
      text: 'ถ้าโอนมัดจำแล้ว แนบสลิปตอนนี้จะได้วันเดิม ถ้ายังไม่ได้โอน ให้จองใหม่',
    };
  return {
    tone: 'danger',
    title: 'หมดเวลาโอนแล้ว วันกลับมาว่างให้คนอื่นจอง',
    text: 'ถ้าโอนมัดจำไปแล้ว แนบสลิปไว้แล้วโทรหาเรา เพื่อย้ายวันหรือรับเงินคืน',
  };
}

const clock = (ms: number) => {
  const seconds = Math.ceil(ms / 1000);
  const two = (n: number) => String(n).padStart(2, '0');
  const hours = Math.floor(seconds / 3600);
  const rest = `${two(Math.floor(seconds / 60) % 60)}:${two(seconds % 60)}`;
  return hours > 0 ? `${hours}:${rest}` : rest;
};

/** นับถอยหลังจากเวลาที่เซิร์ฟเวอร์บอกว่าเหลือ นาฬิกาในเครื่องลูกค้าตั้งผิดก็ไม่มีผล */
function TimeLeft({ left, onEnd }: { left: number; onEnd: () => void }) {
  const [shown, setShown] = useState(left);
  useEffect(() => {
    const end = performance.now() + left;
    setShown(left);
    const timer = setInterval(() => {
      const rest = Math.max(0, end - performance.now());
      setShown(rest);
      if (rest > 0) return;
      clearInterval(timer);
      onEnd();
    }, 1000);
    return () => clearInterval(timer);
  }, [left, onEnd]);
  return (
    <p className="flex items-baseline justify-between gap-inline-md">
      <span>เหลือเวลา</span>
      <span role="timer" className="text-heading-lg tabular-nums">
        {clock(shown)}
      </span>
    </p>
  );
}

function CopyButton({ text, label }: { text: string; label: string }) {
  const [result, setResult] = useState<'done' | 'failed' | null>(null);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setResult('done');
    } catch {
      setResult('failed');
    }
    setTimeout(() => setResult(null), 2500);
  };
  return (
    <Button variant="secondary" size="sm" onClick={() => void copy()}>
      {result === 'done' ? <CheckIcon size="sm" /> : <CopyIcon size="sm" />}
      <span aria-live="polite">
        {result === 'done' ? 'คัดลอกแล้ว' : result === 'failed' ? 'คัดลอกไม่ได้' : label}
      </span>
    </Button>
  );
}

function Transfer({ booking, onEnd }: { booking: GuestBooking; onEnd: () => void }) {
  const { bank, deposit, holdLeft } = booking;
  if (!bank) return null;
  return (
    <SectionCard title={`โอนมัดจำ ${baht(deposit)}`}>
      {holdLeft !== null && <TimeLeft left={holdLeft} onEnd={onEnd} />}
      <dl className="grid gap-stack-sm">
        <div>
          <dt className="text-body-sm text-text-secondary">ธนาคาร</dt>
          <dd className="text-label-lg">{bank.name}</dd>
        </div>
        <div>
          <dt className="text-body-sm text-text-secondary">ชื่อบัญชี</dt>
          <dd className="text-label-lg">{bank.accountName}</dd>
        </div>
        <div>
          <dt className="text-body-sm text-text-secondary">เลขบัญชี</dt>
          <dd className="flex flex-wrap items-center justify-between gap-inline-sm">
            <span className="text-heading-md tabular-nums">{bank.accountNumber}</span>
            <CopyButton text={bank.accountNumber.replace(/\D/g, '')} label="คัดลอกเลขบัญชี" />
          </dd>
        </div>
      </dl>
    </SectionCard>
  );
}

function AttachSlip({
  token,
  onAttached,
}: {
  token: string;
  onAttached: (b: GuestBooking) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<{ message: string; retry?: File } | null>(null);
  const send = async (file: File) => {
    setBusy(true);
    setFailed(null);
    try {
      const image = await shrink(file, SLIP_SIZE, SLIP_QUALITY);
      onAttached(
        await request<GuestBooking>('POST', `/bookings/${encodeURIComponent(token)}/slips`, image),
      );
    } catch (error) {
      // สลิปซ้ำหรือรูปใช้ไม่ได้ ส่งใบเดิมอีกกี่ครั้งก็ไม่ผ่าน จึงไม่มีปุ่มส่งซ้ำ
      const canRetry =
        error instanceof ApiError && ['offline', 'internal', 'limited'].includes(error.code);
      setFailed({ message: messageOf(error), retry: canRetry ? file : undefined });
    }
    setBusy(false);
  };
  return (
    <SectionCard title="แนบสลิป">
      <Field
        label="รูปสลิปจากแอปธนาคาร"
        hint="ใช้รูปเต็มใบที่เห็น QR บนสลิป ระบบจะยืนยันได้ทันที"
        disabled={busy}
      >
        <FileDropzone
          accept="image/*"
          file={null}
          hint={busy ? 'กำลังส่งสลิป' : undefined}
          onFileChange={(file) => file && void send(file)}
        />
      </Field>
      {busy && (
        <p role="status" className="flex items-center gap-inline-sm">
          <Spinner /> กำลังส่งสลิป อย่าเพิ่งปิดหน้านี้
        </p>
      )}
      {failed && (
        <Alert
          tone="danger"
          role="alert"
          title={failed.message}
          action={
            failed.retry && (
              <Button
                variant="secondary"
                size="sm"
                onClick={() => failed.retry && void send(failed.retry)}
              >
                ส่งอีกครั้ง
              </Button>
            )
          }
        />
      )}
    </SectionCard>
  );
}

function Summary({ booking: b }: { booking: GuestBooking }) {
  const rows = [
    ['เลขที่จอง', b.id],
    ['เข้าพัก', longDate(b.checkIn)],
    ['ออก', `${longDate(b.checkOut)} (${nightsText(b.checkIn, b.checkOut)})`],
    ['ที่พัก', describeStay(b)],
    ['มากี่คน', describePeople(b)],
    ['ราคารวม', baht(b.total)],
    ['มัดจำ', baht(b.deposit)],
    ...(b.state === 'expired' || b.state === 'cancelled'
      ? []
      : [['จ่ายวันเข้าพัก', baht(b.dueAtCheckIn)]]),
  ].filter(([, value]) => value);
  return (
    <SectionCard title="รายละเอียดการจอง">
      <dl className="grid gap-stack-sm">
        {rows.map(([name, value]) => (
          <div key={name} className="flex justify-between gap-inline-md">
            <dt className="shrink-0 text-text-secondary">{name}</dt>
            <dd className="text-end">{value}</dd>
          </div>
        ))}
      </dl>
    </SectionCard>
  );
}

export function BookingStatus({
  token,
  initial,
  phone,
}: {
  token: string;
  /** null คือเซิร์ฟเวอร์อ่านไม่ได้ หน้านี้จะลองเองอีกครั้ง */
  initial: GuestBooking | null;
  phone: string;
}) {
  const [booking, setBooking] = useState(initial);
  const [error, setError] = useState<ApiError | null>(null);
  /** คำขอที่เริ่มก่อนแนบสลิปอาจตอบทีหลัง ต้องไม่ทับสถานะที่ใหม่กว่า */
  const latest = useRef(0);

  const show = useCallback(
    (b: GuestBooking) => {
      latest.current += 1;
      setBooking(b);
      setError(null);
      if (b.state === 'booked' || b.state === 'cancelled') forgetBooking(token);
      else if (b.state !== 'expired') saveBooking(token);
    },
    [token],
  );
  const load = useCallback(async () => {
    latest.current += 1;
    const mine = latest.current;
    try {
      const b = await request<GuestBooking>('GET', `/bookings/${encodeURIComponent(token)}`);
      if (mine === latest.current) show(b);
    } catch (e) {
      if (mine === latest.current && e instanceof ApiError) setError(e);
    }
  }, [token, show]);

  useEffect(() => {
    void load();
    const refresh = () => {
      if (document.visibilityState === 'visible') void load();
    };
    const timer = setInterval(refresh, REFRESH_EVERY);
    // มือถือหยุดนับเวลาตอนสลับไปแอปธนาคาร กลับมาแล้วต้องถามเวลาที่เหลือใหม่
    document.addEventListener('visibilitychange', refresh);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [load]);

  if (error?.code === 'not_found' || error?.code === 'invalid')
    return (
      <div className="grid gap-stack-lg">
        <h1 className="wabi-title">ไม่พบการจองนี้</h1>
        <p>ตรวจว่าเปิดลิงก์มาครบ หรือโทรหาเราพร้อมบอกชื่อและวันที่จอง</p>
        <Phones phone={phone} />
      </div>
    );
  if (!booking)
    return (
      <div className="grid gap-stack-lg">
        <h1 className="wabi-title">การจองของคุณ</h1>
        {error ? (
          <Alert
            tone="danger"
            role="alert"
            title={error.message}
            action={
              <Button variant="secondary" size="sm" onClick={() => void load()}>
                ลองใหม่
              </Button>
            }
          />
        ) : (
          <p role="status">กำลังโหลด</p>
        )}
        <Phones phone={phone} />
      </div>
    );

  const message = messageFor(booking);
  const mustAttach = booking.bank !== null || booking.state === 'expired';
  return (
    <div className="grid gap-stack-lg">
      <h1 className="wabi-title">การจองของคุณ</h1>
      <div aria-live="polite">
        <Alert tone={message.tone} title={message.title}>
          {message.text}
        </Alert>
      </div>
      {error && <Alert tone="warning" variant="outline" title="ต่อระบบไม่ได้ ข้อมูลนี้อาจไม่ใช่ล่าสุด" />}
      <Transfer booking={booking} onEnd={load} />
      {booking.canAttach && (mustAttach || booking.state === 'awaiting_confirmation') && (
        <AttachSlip token={token} onAttached={show} />
      )}
      <Summary booking={booking} />
      <div className="grid gap-stack-sm">
        <Phones phone={phone} secondary={booking.state === 'awaiting_transfer'} />
        {(booking.state === 'expired' || booking.state === 'cancelled') && (
          <Button asChild variant="secondary" size="lg" fullWidth>
            <Link href="/#dates">เลือกวันจองใหม่</Link>
          </Button>
        )}
      </div>
      <SaveLink />
    </div>
  );
}

/** ไม่มีบัญชีให้ล็อกอิน ลิงก์นี้เป็นทางเดียวที่กลับมาดูการจองได้ */
function SaveLink() {
  const [url, setUrl] = useState('');
  useEffect(() => setUrl(window.location.href), []);
  return (
    <div className="flex flex-wrap items-center justify-between gap-stack-sm text-body-sm text-text-secondary">
      <p>เก็บลิงก์หน้านี้ไว้ เปิดดูสถานะได้ตลอด อย่าส่งให้คนอื่น</p>
      <CopyButton text={url} label="คัดลอกลิงก์" />
    </div>
  );
}
