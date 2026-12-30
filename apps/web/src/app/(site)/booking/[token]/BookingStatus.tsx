'use client';

import { baht, describePeople, describeStay, type GuestBooking } from '@rkn/shared';
import { ApiError, messageOf, request } from '@rkn/shared/client';
import { shrink } from '@rkn/shared/image';
import { Alert, type AlertTone, Button, Field, FileDropzone, SectionCard, Spinner } from '@rkn/ui';
import { CheckIcon, CopyIcon } from '@rkn/ui/icons';
import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import { PhoneLine, Phones } from '../../_components/Phones';
import { longDate, nightsText } from '../../_lib/dates';
import { forgetBooking, saveBooking } from '../../_lib/saved';

/** ใหญ่กว่ารูปทั่วไป เพราะย่อเล็กไปแล้วอ่าน QR บนสลิปไม่ออก */
const SLIP_SIZE = 2400;
const SLIP_QUALITY = 0.9;
/** API รับรูปได้ไม่เกินนี้ */
const SLIP_BYTES = 4 * 1024 * 1024;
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
        text: 'เลือกรูปสลิปแล้วกด "ส่งสลิป" ก่อนหมดเวลา ไม่อย่างนั้นวันจะกลับมาว่างให้คนอื่นจอง',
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
        title: 'ส่งสลิปแล้ว รอที่บ้านยืนยัน',
        text: 'คุณไม่ต้องทำอะไรต่อ เรากันวันไว้ให้แล้ว ที่บ้านจะเช็กเงินเข้าแล้วยืนยันเอง ถ้ามีปัญหาจะโทรหา',
      };
    case 'booked':
      return {
        tone: 'success',
        title: 'จองสำเร็จ',
        text: b.moneyUnchecked
          ? 'คุณไม่ต้องทำอะไรต่อ มาตามวันเข้าพักได้เลย ที่บ้านจะตรวจยอดโอนภายหลัง ถ้าไม่พบเงินจะโทรหา และอาจต้องยกเลิกการจอง'
          : 'ที่บ้านยืนยันการจองแล้ว คุณไม่ต้องทำอะไรต่อ มาตามวันเข้าพักได้เลย',
      };
    case 'cancelled':
      return { tone: 'danger', title: 'การจองนี้ยกเลิกแล้ว', text: endedText(b) };
    case 'expired':
      return expiredMessage(b);
  }
}

const refundedText = ({ amount, paidOn }: { amount: number; paidOn: string }) =>
  `คืนเงินแล้ว ${baht(amount)} เมื่อ${longDate(paidOn)} ถ้ายังไม่ได้รับ โทรหาเรา`;

function endedText(b: GuestBooking): string {
  if (b.moneyUnchecked)
    return 'ที่บ้านกำลังเช็กยอดโอนของคุณ ถ้ามียอดที่ต้องคืน หน้านี้จะบอกหลังเช็กเสร็จ มีข้อสงสัยโทรหาเรา';
  if (b.refund?.paidOn) return refundedText({ ...b.refund, paidOn: b.refund.paidOn });
  if (b.refund) return `ที่บ้านจะคืนเงินให้ ${baht(b.refund.amount)} ถ้ามีข้อสงสัย โทรหาเรา`;
  return 'ถ้าโอนเงินมาแล้วหรือมีข้อสงสัย โทรหาเรา';
}

function expiredMessage(b: GuestBooking): Message {
  if (b.refund?.paidOn)
    return {
      tone: 'info',
      title: 'การจองนี้หมดเวลาแล้ว',
      text: refundedText({ ...b.refund, paidOn: b.refund.paidOn }),
    };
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

/** พื้นขาวทั้งธีมสว่างและมืด แอปธนาคารจึงสแกนได้ */
function PromptPay({ qr, deposit }: { qr: string; deposit: number }) {
  return (
    <div className="grid justify-items-center gap-stack-sm">
      <div className="rounded-container-sm bg-white p-inset-sm">
        {/* รูปวาดมาจาก API เป็น data URL อยู่แล้ว จึงใช้ img ธรรมดา */}
        <img
          src={qr}
          alt={`QR พร้อมเพย์ ยอด ${baht(deposit)}`}
          className="w-full max-w-[14rem] [image-rendering:pixelated]"
        />
      </div>
      <p className="text-center text-body-sm text-text-secondary">
        สแกนด้วยแอปธนาคาร ยอด {baht(deposit)} ขึ้นให้เอง มีมือถือเครื่องเดียว ให้บันทึกรูปแล้วเลือกรูปนี้ในแอปธนาคาร
      </p>
      <Button asChild variant="secondary" size="sm">
        <a href={qr} download={`promptpay-${deposit}.png`}>
          บันทึกรูป QR
        </a>
      </Button>
    </div>
  );
}

function Transfer({ booking, onEnd }: { booking: GuestBooking; onEnd: () => void }) {
  const { bank, deposit, holdLeft } = booking;
  if (!bank) return null;
  return (
    <SectionCard title={`โอนมัดจำ ${baht(deposit)}`}>
      {holdLeft !== null && <TimeLeft left={holdLeft} onEnd={onEnd} />}
      {bank.qr && <PromptPay qr={bank.qr} deposit={deposit} />}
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

/** ย่อรูปให้ไม่เกินขนาดที่ API รับ รูปจากกล้องที่ละเอียดมากต้องย่อแรงขึ้น */
async function prepare(file: File): Promise<Blob> {
  const tries = [
    [SLIP_SIZE, SLIP_QUALITY],
    [SLIP_SIZE, 0.75],
    [1600, 0.75],
  ] as const;
  for (const [size, quality] of tries) {
    const image = await shrink(file, size, quality);
    if (image.size <= SLIP_BYTES) return image;
  }
  throw new Error('รูปใหญ่เกินไป ให้แคปหน้าจอสลิปแล้วเลือกรูปที่แคปแทน');
}

/** บอกว่าทำไมไฟล์นี้ส่งไม่ได้ และต้องทำอะไรต่อ */
function whyNot(file: File, error: unknown): string {
  if (/\.hei[cf]$/i.test(file.name) || /hei[cf]/.test(file.type))
    return 'เปิดรูป HEIC ไม่ได้ ให้แคปหน้าจอสลิปแล้วเลือกรูปที่แคปแทน';
  if (file.type && !file.type.startsWith('image/')) return 'ไฟล์นี้ไม่ใช่รูป ให้แคปหน้าจอสลิปแล้วเลือกรูปที่แคป';
  return messageOf(error);
}

const show = (el: HTMLElement) => {
  el.scrollIntoView({ block: 'nearest' });
  el.querySelector('button')?.focus({ preventScroll: true });
};

interface Picked {
  image: Blob;
  url: string;
}

function AttachSlip({
  token,
  counting,
  sentBefore,
  onAttached,
}: {
  token: string;
  /** กำลังนับเวลาโอนอยู่ */
  counting: boolean;
  /** ส่งมาแล้วอย่างน้อยใบหนึ่ง ส่งเพิ่มหรือไม่ก็ได้ */
  sentBefore: boolean;
  onAttached: (b: GuestBooking) => void;
}) {
  const [picked, setPicked] = useState<Picked | null>(null);
  const [busy, setBusy] = useState<'opening' | 'sending' | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const actions = useRef<HTMLDivElement>(null);
  /** เลือกรูปใหม่ระหว่างที่รูปเก่ายังเปิดไม่เสร็จ ต้องได้รูปล่าสุด */
  const latest = useRef(0);
  const sending = useRef(false);

  useEffect(() => {
    if (!picked) return;
    return () => URL.revokeObjectURL(picked.url);
  }, [picked]);

  const choose = useCallback(async (file: File) => {
    if (sending.current) return;
    latest.current += 1;
    const mine = latest.current;
    setFailed(null);
    setPicked(null);
    setBusy('opening');
    try {
      const image = await prepare(file);
      if (mine !== latest.current) return;
      setPicked({ image, url: URL.createObjectURL(image) });
    } catch (error) {
      if (mine !== latest.current) return;
      setFailed(whyNot(file, error));
    }
    setBusy(null);
  }, []);

  // วางรูปพลาดช่องไป เบราว์เซอร์จะเปิดรูปนั้นแทนหน้านี้ ดูเหมือนส่งแล้วทั้งที่ยังไม่ได้ส่ง จึงรับไว้ทั้งหน้า
  useEffect(() => {
    const carries = (e: DragEvent) =>
      ['Files', 'text/uri-list'].some((type) => e.dataTransfer?.types.includes(type));
    const over = (e: DragEvent) => {
      if (carries(e)) e.preventDefault();
    };
    const drop = (e: DragEvent) => {
      if (!carries(e)) return;
      const file = e.dataTransfer?.files[0];
      // วางในช่องเลือกไฟล์ ช่องรับไฟล์ไปแล้ว
      if (e.defaultPrevented && file) return;
      e.preventDefault();
      if (sending.current) return;
      if (file) void choose(file);
      else setFailed('ลากรูปจากแอปนั้นมาไม่ได้ บันทึกรูปลงเครื่องก่อน แล้วกดช่องเพื่อเลือกไฟล์');
    };
    window.addEventListener('dragover', over);
    window.addEventListener('drop', drop);
    return () => {
      window.removeEventListener('dragover', over);
      window.removeEventListener('drop', drop);
    };
  }, [choose]);

  async function send() {
    if (!picked || sending.current) return;
    sending.current = true;
    setBusy('sending');
    setFailed(null);
    try {
      const booking = await request<GuestBooking>(
        'POST',
        `/bookings/${encodeURIComponent(token)}/slips`,
        picked.image,
      );
      setPicked(null);
      onAttached(booking);
    } catch (error) {
      // สลิปซ้ำหรือรูปใช้ไม่ได้ ส่งใบเดิมอีกกี่ครั้งก็ไม่ผ่าน จึงให้เลือกใบใหม่
      const again =
        error instanceof ApiError && ['offline', 'internal', 'limited'].includes(error.code);
      if (!again) setPicked(null);
      setFailed(`ยังไม่ได้ส่ง ${messageOf(error)}`);
    }
    sending.current = false;
    setBusy(null);
  }

  return (
    <SectionCard title={sentBefore ? 'ส่งรูปเพิ่ม (ไม่บังคับ)' : 'แนบสลิป'}>
      {sentBefore && (
        <p className="text-body-sm text-text-secondary">
          ส่งมาแล้วไม่ต้องส่งซ้ำ ถ้ามีรูปที่เห็น QR บนสลิปชัดกว่าเดิม ส่งเพิ่มได้
        </p>
      )}
      {counting && !sentBefore && (
        <p className="text-body-sm text-text-secondary">
          ส่งสลิปแล้วเวลาจะหยุดนับ จองได้แม้กลางคืน ที่บ้านตรวจเงินทีหลัง
        </p>
      )}
      {picked && (
        <div className="grid gap-stack-sm">
          {/* รูปในเครื่องลูกค้า ยังไม่ได้ส่งขึ้นไป จึงใช้ img ธรรมดา */}
          <img
            src={picked.url}
            alt="รูปที่เลือกไว้ ยังไม่ได้ส่ง"
            className="mx-auto max-h-[45vh] rounded-container-sm border border-border-subtle"
            onLoad={() => actions.current && show(actions.current)}
          />
          <div ref={actions} className="grid gap-stack-xs">
            <p role="status" className="text-center text-label-md">
              ยังไม่ได้ส่ง ดูว่าเป็นสลิปใบที่ถูก แล้วกดปุ่มนี้
            </p>
            <Button
              size="lg"
              fullWidth
              loading={busy === 'sending'}
              loadingLabel="กำลังส่งสลิป"
              onClick={() => void send()}
            >
              ส่งสลิป
            </Button>
          </div>
        </div>
      )}
      {busy && (
        <p role="status" className="flex items-center gap-inline-sm">
          <Spinner /> {busy === 'opening' ? 'กำลังเปิดรูป' : 'กำลังส่ง อย่าเพิ่งปิดหน้านี้'}
        </p>
      )}
      {failed && <Alert tone="danger" role="alert" title={failed} />}
      <Field
        label={picked ? 'เปลี่ยนรูป' : 'รูปสลิปจากแอปธนาคาร'}
        hint="ใช้รูปเต็มใบที่เห็น QR บนสลิป ระบบจะยืนยันได้ทันที"
        disabled={busy === 'sending'}
      >
        <FileDropzone
          accept="image/*"
          file={null}
          onFileChange={(file) => file && void choose(file)}
        />
      </Field>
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
    [
      'ราคารวม',
      b.commonFee > 0 ? `${baht(b.total)} (รวมค่าส่วนกลาง ${baht(b.commonFee)})` : baht(b.total),
    ],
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
  /** ส่งสลิปจากหน้านี้ไปกี่ครั้งแล้ว */
  const [sent, setSent] = useState(0);
  const status = useRef<HTMLDivElement>(null);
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
  const attached = useCallback(
    (b: GuestBooking) => {
      show(b);
      setSent((n) => n + 1);
    },
    [show],
  );
  // ลูกค้ากำลังดูอยู่ที่ช่องแนบ ต้องพาไปดูข้อความว่าส่งแล้ว
  useEffect(() => {
    if (!sent) return;
    status.current?.scrollIntoView({ block: 'center' });
    status.current?.focus({ preventScroll: true });
  }, [sent]);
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
  const sentBefore = booking.state === 'awaiting_confirmation' || booking.lateSlip;
  // สถานะที่ลูกค้าต้องติดต่อเอง ที่เหลือบอกเบอร์ไว้เฉย ๆ
  const mustCall =
    booking.state === 'cancelled' || (booking.state === 'expired' && !booking.datesStillFree);
  return (
    <div className="grid gap-stack-lg">
      <h1 className="wabi-title">การจองของคุณ</h1>
      <div
        ref={status}
        tabIndex={-1}
        aria-live="polite"
        className="wds-focus-ring rounded-container-sm"
      >
        <Alert
          tone={message.tone}
          title={sent && booking.state === 'booked' ? 'ส่งสลิปแล้ว จองสำเร็จ' : message.title}
        >
          {message.text}
        </Alert>
      </div>
      {error && <Alert tone="warning" variant="outline" title="ต่อระบบไม่ได้ ข้อมูลนี้อาจไม่ใช่ล่าสุด" />}
      <Transfer booking={booking} onEnd={load} />
      {booking.canAttach && (mustAttach || booking.state === 'awaiting_confirmation') && (
        <AttachSlip
          token={token}
          counting={booking.holdLeft !== null}
          sentBefore={sentBefore}
          onAttached={attached}
        />
      )}
      <Summary booking={booking} />
      <div className="grid gap-stack-sm">
        {mustCall ? <Phones phone={phone} /> : <PhoneLine phone={phone} />}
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
