import {
  type BookingActionInput,
  type BookingDetail,
  type Settings,
  todayInThailand,
} from '@rkn/shared';
import Link from 'next/link';
import { type FormEvent, useState } from 'react';
import { messageOf, useBooking, useBookingAction, useSettings } from '../_lib/api';
import {
  actorName,
  baht,
  dateTime,
  describeActivity,
  describeStay,
  guestMessage,
  longDate,
  nightsText,
  phoneText,
  timeLeft,
  useNow,
} from '../_lib/format';
import { Choices, ErrorText, Sheet, StatusTag, useToast, Waiting } from './ui';

type Asking = 'receive_deposit' | 'waive_deposit' | 'cancel' | 'no_show' | 'check_out';
type Send = (input: BookingActionInput, done: string) => void;

function ActionSheet({
  asking,
  b,
  send,
  busy,
  error,
  onClose,
}: {
  asking: Asking;
  b: BookingDetail;
  send: Send;
  busy: boolean;
  error: Error | null;
  onClose: () => void;
}) {
  const [amount, setAmount] = useState(String(b.deposit));
  const [by, setBy] = useState<'guest' | 'us'>('guest');
  const [reason, setReason] = useState('');
  const { version } = b;
  const refund = by === 'us' ? b.depositPaid : b.policy.refund;

  const forms: Record<
    Asking,
    { title: string; button: string; body: React.ReactNode; submit: () => void }
  > = {
    receive_deposit: {
      title: 'รับมัดจำแล้ว',
      button: 'ยืนยันการจอง',
      body: (
        <>
          <p>เช็กยอดเข้าบัญชีก่อนกด</p>
          <label className="field">
            ยอดที่ได้รับ (บาท)
            <input
              inputMode="numeric"
              value={amount}
              onChange={(e) => setAmount(e.target.value.replace(/\D/g, ''))}
            />
          </label>
        </>
      ),
      submit: () =>
        send({ action: 'receive_deposit', version, amount: Number(amount) }, 'ยืนยันการจองแล้ว'),
    },
    waive_deposit: {
      title: 'ไม่ต้องมัดจำ',
      button: 'ยืนยันโดยไม่มัดจำ',
      body: (
        <p>
          ยืนยันการจองของ {b.guestName} โดยไม่เก็บมัดจำ แล้วเก็บเต็ม {baht(b.total)} ในวันเข้าพัก
        </p>
      ),
      submit: () => send({ action: 'waive_deposit', version }, 'ยืนยันการจองแล้ว'),
    },
    no_show: {
      title: 'ลูกค้าไม่มา',
      button: 'บันทึกว่าไม่มา',
      body: (
        <p>ไม่คืนมัดจำ{b.depositPaid > 0 && ` ${baht(b.depositPaid)}`} และตั้งแต่คืนนี้ไปจะว่างให้คนอื่นจอง</p>
      ),
      submit: () => send({ action: 'no_show', version }, 'บันทึกว่าไม่มาแล้ว'),
    },
    check_out: {
      title: 'ออกแล้ว',
      button: 'บันทึกว่าออกแล้ว',
      body: (
        <p>{b.balance > 0 ? `ยอดที่ต้องเก็บวันเข้าพัก ${baht(b.balance)} เก็บครบแล้วใช่ไหม` : 'ไม่มียอดค้าง'}</p>
      ),
      submit: () => send({ action: 'check_out', version }, 'บันทึกว่าออกแล้ว'),
    },
    cancel: {
      title: 'ยกเลิกการจอง',
      button: 'ยกเลิกการจอง',
      body: (
        <>
          <Choices
            label="ใครยกเลิก"
            value={by}
            onChange={setBy}
            options={[
              ['guest', 'ลูกค้ายกเลิก'],
              ['us', 'น้ำหลากหรือเราปิด'],
            ]}
          />
          <p>
            {b.depositPaid === 0 ? (
              'ยังไม่ได้รับมัดจำ ไม่มียอดต้องคืน'
            ) : refund > 0 ? (
              <>
                ต้องคืนมัดจำ <b>{baht(refund)}</b>
              </>
            ) : (
              `ไม่คืนมัดจำ ${baht(b.depositPaid)} ตามกติกา${b.policy.canMove ? ' แต่เลื่อนวันแทนได้' : ''}`
            )}
          </p>
          <label className="field">
            เหตุผล (ไม่ใส่ก็ได้)
            <input value={reason} maxLength={500} onChange={(e) => setReason(e.target.value)} />
          </label>
        </>
      ),
      submit: () => send({ action: 'cancel', version, by, reason }, 'ยกเลิกแล้ว วันกลับมาว่าง'),
    },
  };
  const form = forms[asking];
  return (
    <Sheet title={form.title} onClose={onClose}>
      <form
        onSubmit={(e: FormEvent) => {
          e.preventDefault();
          form.submit();
        }}
      >
        {form.body}
        <ErrorText>{error?.message}</ErrorText>
        <button
          type="submit"
          className={asking === 'cancel' || asking === 'no_show' ? 'danger' : 'primary'}
          disabled={busy || (asking === 'receive_deposit' && Number(amount) < 1)}
        >
          {form.button}
        </button>
      </form>
    </Sheet>
  );
}

function PolicyNote({ b, settings }: { b: BookingDetail; settings: Settings }) {
  if (b.status !== 'confirmed') return null;
  const { rule, canMove, moveUntil } = b.policy;
  const text =
    rule === 'full_refund'
      ? 'ถ้าลูกค้ายกเลิกวันนี้ คืนมัดจำเต็ม'
      : rule === 'no_refund'
        ? 'ถึงวันเข้าพักแล้ว ยกเลิกไม่คืนมัดจำ'
        : canMove && moveUntil
          ? `เหลือไม่ถึง ${settings.fullRefundDays} วัน ไม่คืนมัดจำ แต่เลื่อนได้ 1 ครั้ง ถึง ${longDate(moveUntil)}`
          : 'ใช้สิทธิ์เลื่อนไปแล้ว ยกเลิกไม่คืนมัดจำ';
  return <p className="muted">{text}</p>;
}

/** รายละเอียดและทุกปุ่มของการจองหนึ่งรายการ ใช้ทั้งหน้าเต็มและข้างปฏิทินบนจอคอม */
export function BookingPanel({ id, heading: Heading }: { id: string; heading: 'h1' | 'h2' }) {
  const now = useNow();
  const booking = useBooking(id);
  const settings = useSettings();
  const act = useBookingAction(id);
  const toast = useToast();
  const [asking, setAsking] = useState<Asking | null>(null);
  const b = booking.data;
  if (!b || !settings.data)
    return (
      <Waiting
        error={booking.error ?? settings.error}
        retry={() => {
          void booking.refetch();
          void settings.refetch();
        }}
      />
    );

  const send: Send = (input, done) =>
    act.mutate(input, {
      onSuccess: () => {
        setAsking(null);
        toast(done);
      },
      onError: (e) => {
        if (!asking) toast(messageOf(e));
      },
    });
  const ask = (a: Asking) => {
    act.reset();
    setAsking(a);
  };
  const can = (a: string) => (b.actions as string[]).includes(a);
  const arrived = todayInThailand(now) >= b.checkIn;
  const { version } = b;
  const s = settings.data;
  const shareable = b.status === 'pending_deposit' || b.status === 'confirmed';
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(guestMessage(b, s));
      toast('คัดลอกแล้ว วางในแชตของลูกค้าได้เลย');
    } catch {
      toast('คัดลอกไม่ได้ ลองเปิดในเบราว์เซอร์อื่น');
    }
  };

  return (
    <article className="panel">
      <header>
        <div className="title">
          <Heading>{b.guestName}</Heading>
          <StatusTag status={b.status} />
        </div>
        <p className="contact">
          <a className="button" href={`tel:${b.phone}`}>
            โทร {phoneText(b.phone)}
          </a>
          <span className="muted">เลขที่จอง {b.id}</span>
        </p>
      </header>

      <div className="info">
        {b.status === 'pending_deposit' && b.holdExpiresAt && (
          <p className="callout">
            <b>รอมัดจำ {baht(b.deposit)}</b>
            เหลือเวลา {timeLeft(b.holdExpiresAt, now)} (ถึง {dateTime(b.holdExpiresAt)})
          </p>
        )}
        {b.status === 'cancelled' && (
          <p className="callout">
            <b>{b.refundDue ? `ต้องคืนมัดจำ ${baht(b.refundDue)}` : 'ไม่มียอดต้องคืน'}</b>
            {b.cancelledBy === 'us' ? 'เราเป็นฝ่ายปิด' : 'ลูกค้ายกเลิก'}
            {b.cancelReason && `: ${b.cancelReason}`}
          </p>
        )}

        <div className="facts-block">
          <dl className="facts">
            <dt>เข้าพัก</dt>
            <dd>{longDate(b.checkIn)}</dd>
            <dt>ออก</dt>
            <dd>
              {longDate(b.checkOut)} ({nightsText(b.checkIn, b.checkOut)})
            </dd>
            <dt>ที่พัก</dt>
            <dd>{describeStay(b)}</dd>
            {b.note && (
              <>
                <dt>โน้ต</dt>
                <dd className="note">{b.note}</dd>
              </>
            )}
            <dt>ยอดรวม</dt>
            <dd>
              {baht(b.total)}
              {b.extraBedPricePending && ' (ยังไม่รวมเตียงเสริม รอราคา)'}
            </dd>
            <dt>มัดจำ</dt>
            <dd>
              {b.depositWaived
                ? 'ไม่ต้องมัดจำ'
                : b.depositPaid > 0
                  ? `รับแล้ว ${baht(b.depositPaid)}`
                  : `${baht(b.deposit)} ยังไม่ได้รับ`}
            </dd>
            {['confirmed', 'checked_in'].includes(b.status) && (
              <>
                <dt>{b.balance < 0 ? 'รับเกิน' : 'เก็บอีก'}</dt>
                <dd>
                  <strong>{baht(Math.abs(b.balance))}</strong>
                </dd>
              </>
            )}
          </dl>
          <PolicyNote b={b} settings={s} />
        </div>
      </div>
      <div className="side">
        <div className="main-actions">
          <div className="actions">
            {can('receive_deposit') && (
              <button type="button" className="primary" onClick={() => ask('receive_deposit')}>
                รับมัดจำแล้ว
              </button>
            )}
            {can('check_in') && arrived && (
              <button
                type="button"
                className="primary"
                disabled={act.isPending}
                onClick={() => send({ action: 'check_in', version }, 'บันทึกว่าเข้าพักแล้ว')}
              >
                เข้าพักแล้ว
              </button>
            )}
            {can('check_out') && (
              <button type="button" className="primary" onClick={() => ask('check_out')}>
                ออกแล้ว
              </button>
            )}
            {shareable && (
              <button type="button" onClick={() => void copy()}>
                คัดลอกข้อความส่งลูกค้า
              </button>
            )}
            {can('waive_deposit') && (
              <button type="button" onClick={() => ask('waive_deposit')}>
                ไม่ต้องมัดจำ
              </button>
            )}
            {can('extend_hold') && (
              <button
                type="button"
                disabled={act.isPending}
                onClick={() => send({ action: 'extend_hold', version }, 'ต่อเวลาโอนแล้ว')}
              >
                ต่อเวลาโอน
              </button>
            )}
            {can('restore') && b.checkOut > todayInThailand(now) && (
              <button
                type="button"
                disabled={act.isPending}
                onClick={() => send({ action: 'restore', version }, 'นำการจองกลับมาแล้ว')}
              >
                นำกลับมา
              </button>
            )}
          </div>
          {b.status === 'pending_deposit' && !s.bankAccountNumber && (
            <p className="muted">
              ข้อความส่งลูกค้ายังไม่มีเลขบัญชี <Link href="/admin/settings">ใส่ในตั้งค่า</Link>
            </p>
          )}
        </div>
        <div className="actions">
          {b.editable && (
            <Link className="button" href={`/admin/bookings/${b.id}/edit`}>
              แก้หรือเลื่อนวัน
            </Link>
          )}
          {can('no_show') && arrived && (
            <button type="button" className="danger-quiet" onClick={() => ask('no_show')}>
              ไม่มา
            </button>
          )}
          {can('cancel') && (
            <button type="button" className="danger-quiet" onClick={() => ask('cancel')}>
              ยกเลิกการจอง
            </button>
          )}
        </div>

        <section>
          <h2>ประวัติ</h2>
          <ol className="activity">
            {b.activity.map((a) => {
              const { title, detail } = describeActivity(a);
              return (
                <li key={a.id}>
                  <b>{title}</b>
                  {detail && <span>{detail}</span>}
                  <small>
                    {dateTime(a.at)} {actorName(a.actor)}
                  </small>
                </li>
              );
            })}
          </ol>
        </section>
      </div>
      {asking && (
        <ActionSheet
          asking={asking}
          b={b}
          send={send}
          busy={act.isPending}
          error={act.error}
          onClose={() => setAsking(null)}
        />
      )}
    </article>
  );
}
