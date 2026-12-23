import {
  type BookingActionRequest,
  type BookingDetail,
  METHOD_LABEL,
  needsRefund,
  PAYMENT_LABEL,
  type PaymentMethod,
  refundOnCancel,
  type Settings,
  todayInThailand,
} from '@rkn/shared';
import Link from 'next/link';
import { type FormEvent, type ReactNode, useState } from 'react';
import {
  messageOf,
  useAttachSlip,
  useBooking,
  useBookingAction,
  useItems,
  useRemoveSlip,
  useSettings,
} from '../_lib/api';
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
  shortDate,
  timeLeft,
  useNow,
} from '../_lib/format';
import {
  AmountField,
  Choices,
  ConfirmButton,
  ErrorText,
  Photo,
  PhotoPicker,
  Sheet,
  StatusTag,
  useToast,
  Waiting,
} from './ui';

type Asking =
  | 'receive_deposit'
  | 'waive_deposit'
  | 'check_in'
  | 'check_out'
  | 'receive_payment'
  | 'pay_refund'
  | 'cancel'
  | 'no_show';
type Send = (input: BookingActionRequest, done: string) => void;

const METHODS = Object.entries(METHOD_LABEL) as [PaymentMethod, string][];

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
  const [kind, setKind] = useState<'balance' | 'damage'>(b.balance > 0 ? 'balance' : 'damage');
  const [amount, setAmount] = useState(() =>
    String(asking === 'receive_deposit' ? b.deposit : b.balance > 0 ? b.balance : ''),
  );
  const [method, setMethod] = useState<PaymentMethod>('transfer');
  // ไม่เลือกให้ก่อน กันกดผ่านแล้วบันทึกว่าเก็บเงินทั้งที่ยังไม่ได้เก็บ
  const [collected, setCollected] = useState<PaymentMethod | 'none' | ''>('');
  const [by, setBy] = useState<'guest' | 'us'>('guest');
  const [reason, setReason] = useState('');
  const { version } = b;
  const refund = refundOnCancel(by, b, b.policy);
  const owed = b.balance > 0;
  const payment =
    collected === 'cash' || collected === 'transfer'
      ? { amount: b.balance, method: collected }
      : undefined;
  const methodField = (
    <Choices label="วิธีจ่าย" options={METHODS} value={method} onChange={setMethod} />
  );
  const collectField = owed ? (
    <>
      <p>
        ยอดที่ต้องเก็บ <b>{baht(b.balance)}</b> เก็บแล้วหรือยัง
      </p>
      <Choices
        label="เก็บเงินแล้วหรือยัง"
        value={collected}
        onChange={setCollected}
        options={[
          ['cash', 'เงินสดแล้ว'],
          ['transfer', 'โอนแล้ว'],
          ['none', 'ยังไม่เก็บ'],
        ]}
      />
    </>
  ) : (
    <p>เก็บเงินครบแล้ว</p>
  );

  const forms: Record<
    Asking,
    { title: string; button: string; body: ReactNode; submit: () => void; blocked?: boolean }
  > = {
    receive_deposit: {
      title: 'รับมัดจำแล้ว',
      button: 'ยืนยันการจอง',
      body: (
        <>
          <p>เช็กยอดเข้าบัญชีก่อนกด</p>
          <AmountField label="ยอดที่ได้รับ (บาท)" value={amount} onChange={setAmount} />
          {methodField}
        </>
      ),
      submit: () =>
        send(
          { action: 'receive_deposit', version, amount: Number(amount), method },
          'ยืนยันการจองแล้ว',
        ),
      blocked: Number(amount) < 1,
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
    check_in: {
      title: 'ลูกค้ามาแล้ว',
      button: 'บันทึกว่าเข้าพักแล้ว',
      body: collectField,
      submit: () => send({ action: 'check_in', version, payment }, 'บันทึกว่าเข้าพักแล้ว'),
      blocked: owed && !collected,
    },
    check_out: {
      title: 'ลูกค้าออกแล้ว',
      button: 'บันทึกว่าออกแล้ว',
      body: collectField,
      submit: () => send({ action: 'check_out', version, payment }, 'บันทึกว่าออกแล้ว'),
      blocked: owed && !collected,
    },
    receive_payment: {
      title: 'รับเงิน',
      button: 'บันทึกเงินที่รับ',
      body: (
        <>
          {owed && (
            <Choices
              label="ค่าอะไร"
              value={kind}
              onChange={(k) => {
                setKind(k);
                setAmount(k === 'balance' ? String(b.balance) : '');
              }}
              options={[
                ['balance', PAYMENT_LABEL.balance],
                ['damage', PAYMENT_LABEL.damage],
              ]}
            />
          )}
          <AmountField
            label={kind === 'balance' ? 'ยอดที่ได้รับ (บาท)' : 'ค่าเสียหายที่เก็บได้ (บาท)'}
            value={amount}
            onChange={setAmount}
          />
          {methodField}
        </>
      ),
      submit: () =>
        send(
          { action: 'receive_payment', version, kind, amount: Number(amount), method },
          'บันทึกเงินแล้ว',
        ),
      blocked: Number(amount) < 1,
    },
    pay_refund: {
      title: 'คืนเงินแล้ว',
      button: 'บันทึกว่าคืนแล้ว',
      body: (
        <>
          <p>
            คืนเงินให้ {b.guestName} <b>{baht(b.refundDue ?? 0)}</b>
          </p>
          {methodField}
        </>
      ),
      submit: () => send({ action: 'pay_refund', version, method }, 'บันทึกการคืนเงินแล้ว'),
    },
    no_show: {
      title: 'ลูกค้าไม่มา',
      button: 'บันทึกว่าไม่มา',
      body: (
        <p>
          ไม่คืนมัดจำ{b.depositPaid > 0 && ` ${baht(b.depositPaid)}`} และตั้งแต่คืนนี้ไปจะว่างให้คนอื่นจอง
          {b.paid > b.depositPaid && ` ส่วนที่จ่ายเกินมัดจำ ${baht(b.paid - b.depositPaid)} ต้องคืน`}
        </p>
      ),
      submit: () => send({ action: 'no_show', version }, 'บันทึกว่าไม่มาแล้ว'),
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
            {b.paid === 0 ? (
              'ยังไม่ได้รับเงิน ไม่มียอดต้องคืน'
            ) : refund > 0 ? (
              <>
                ต้องคืนเงิน <b>{baht(refund)}</b>
                {refund < b.paid && ` ส่วนมัดจำ ${baht(b.depositPaid)} ไม่คืนตามกติกา`}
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
          disabled={busy || form.blocked}
        >
          {form.button}
        </button>
      </form>
    </Sheet>
  );
}

/** เงินทุกก้อนของการจองนี้ กดผิดถอยได้ทีละรายการจากล่าสุด */
function Payments({ b, send, busy }: { b: BookingDetail; send: Send; busy: boolean }) {
  if (b.payments.length === 0) return null;
  const last = b.payments.at(-1);
  return (
    <section>
      <h2>เงิน</h2>
      <ul className="list ledger">
        {b.payments.map((p) => (
          <li key={p.id} className="row">
            <span>
              {PAYMENT_LABEL[p.kind]}
              <small>
                {shortDate(p.paidOn)} {METHOD_LABEL[p.method]}
              </small>
            </span>
            <span className="end">
              {p === last && b.actions.includes('void_payment') && (
                <ConfirmButton
                  label={`เอารายการ${PAYMENT_LABEL[p.kind]}ออก`}
                  confirm="ยืนยันเอาออก"
                  disabled={busy}
                  onConfirm={() =>
                    send(
                      { action: 'void_payment', version: b.version, paymentId: p.id },
                      'เอารายการเงินออกแล้ว',
                    )
                  }
                >
                  เอาออก
                </ConfirmButton>
              )}
              <b>{p.kind === 'refund' ? `−${baht(p.amount)}` : baht(p.amount)}</b>
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

function Slips({ b }: { b: BookingDetail }) {
  const attach = useAttachSlip(b.id);
  const remove = useRemoveSlip(b.id);
  const toast = useToast();
  if (b.slips.length === 0 && !b.editable) return null;
  return (
    <section>
      <h2>สลิป</h2>
      {b.slips.length > 0 && (
        <ul className="photos">
          {b.slips.map((s, i) => (
            <li key={s.id}>
              <Photo id={s.id} alt={`สลิป ${dateTime(s.createdAt)}`} />
              <ConfirmButton
                label={`เอาสลิปรูปที่ ${i + 1} ออก`}
                confirm="ยืนยัน"
                disabled={remove.isPending}
                onConfirm={() => remove.mutate(s.id, { onError: (e) => toast(messageOf(e)) })}
              >
                เอาออก
              </ConfirmButton>
            </li>
          ))}
        </ul>
      )}
      {b.editable && b.slips.length < 5 && (
        <div>
          <PhotoPicker
            busy={attach.isPending}
            onPick={(file) =>
              attach.mutate(file, {
                onSuccess: () => toast('แนบสลิปแล้ว'),
                onError: (e) => toast(messageOf(e)),
              })
            }
          >
            แนบรูปสลิป
          </PhotoPicker>
        </div>
      )}
      <p className="muted">รูปสลิปลบเองหลังลูกค้าออก 90 วัน</p>
    </section>
  );
}

const PROBLEM = { missing: 'หาย', broken: 'เสีย' };
function StayCheckResult({ b }: { b: BookingDetail }) {
  if (!b.check) return null;
  return (
    <section>
      <h2>เช็กของแล้ว</h2>
      {b.check.issues.length === 0 ? (
        <p>ของครบ ไม่มีอะไรเสีย</p>
      ) : (
        <ul>
          {b.check.issues.map((i) => (
            <li key={i.itemId}>
              {i.name} {PROBLEM[i.problem]} {i.quantity}
              {i.note && <small>{i.note}</small>}
            </li>
          ))}
        </ul>
      )}
      <small>
        {dateTime(b.check.at)} {actorName(b.check.actor)}
      </small>
    </section>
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

const refundText = (b: BookingDetail) =>
  !b.refundDue
    ? 'ไม่มียอดต้องคืน'
    : b.refundedOn
      ? `คืนเงินแล้ว ${baht(b.refundDue)} เมื่อ ${shortDate(b.refundedOn)}`
      : `ต้องคืนเงิน ${baht(b.refundDue)}`;

/** รายละเอียดและทุกปุ่มของการจองหนึ่งรายการ ใช้ทั้งหน้าเต็มและข้างปฏิทินบนจอคอม */
export function BookingPanel({ id, heading: Heading }: { id: string; heading: 'h1' | 'h2' }) {
  const now = useNow();
  const booking = useBooking(id);
  const settings = useSettings();
  const items = useItems();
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
        <p>
          <Link href={`/admin/customers/${b.customerId}`}>
            {b.history.visits || b.history.noShows
              ? `ลูกค้าเก่า${b.history.visits ? ` เคยมา ${b.history.visits} ครั้ง` : ''}${b.history.noShows ? ` เคยไม่มา ${b.history.noShows} ครั้ง` : ''}`
              : 'ลูกค้าใหม่'}
          </Link>
        </p>
      </header>

      <div className="info">
        {b.status === 'pending_deposit' && b.holdExpiresAt && (
          <p className="callout money">
            <b>รอมัดจำ {baht(b.deposit)}</b>
            เหลือเวลา {timeLeft(b.holdExpiresAt, now)} (ถึง {dateTime(b.holdExpiresAt)})
          </p>
        )}
        {b.status === 'pending_review' && (
          <p className="callout money">
            <b>รอตรวจสลิป {baht(b.deposit)}</b>
            เช็กยอดเข้าบัญชีแล้วกดรับมัดจำ วันยังกันไว้ให้จนกว่าจะตรวจ
          </p>
        )}
        {b.status === 'checked_out' && b.balance > 0 && (
          <p className="callout money">
            <b>ยังเก็บเงินไม่ครบ ขาด {baht(b.balance)}</b>
          </p>
        )}
        {b.status === 'no_show' && !!b.refundDue && (
          <p className={needsRefund(b) ? 'callout money' : 'callout'}>
            <b>{refundText(b)}</b>
            ส่วนที่จ่ายเกินมัดจำ
          </p>
        )}
        {b.status === 'cancelled' && (
          <p className={needsRefund(b) ? 'callout money' : 'callout'}>
            <b>{refundText(b)}</b>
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
            {['confirmed', 'checked_in', 'checked_out'].includes(b.status) && (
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
            {can('reject_slip') && (
              <button
                type="button"
                disabled={act.isPending}
                onClick={() =>
                  send({ action: 'reject_slip', version }, 'กลับไปรอมัดจำ เริ่มนับเวลาใหม่แล้ว')
                }
              >
                สลิปไม่ถูก
              </button>
            )}
            {can('pay_refund') && needsRefund(b) && (
              <button type="button" className="primary" onClick={() => ask('pay_refund')}>
                คืนเงินแล้ว
              </button>
            )}
            {can('check_in') && arrived && (
              <button type="button" className="primary" onClick={() => ask('check_in')}>
                เข้าพักแล้ว
              </button>
            )}
            {can('check_out') && (
              <button type="button" className="primary" onClick={() => ask('check_out')}>
                ออกแล้ว
              </button>
            )}
            {b.status === 'checked_out' && !b.check && items.data?.some((i) => i.inCheck) && (
              <Link className="button primary" href={`/admin/bookings/${b.id}/check`}>
                เช็กของ
              </Link>
            )}
            {can('receive_payment') && (
              <button type="button" onClick={() => ask('receive_payment')}>
                รับเงิน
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
            <button type="button" onClick={() => ask('no_show')}>
              ไม่มา
            </button>
          )}
          {can('cancel') && (
            <button type="button" onClick={() => ask('cancel')}>
              ยกเลิกการจอง
            </button>
          )}
        </div>

        <Slips b={b} />
        <Payments b={b} send={send} busy={act.isPending} />
        <StayCheckResult b={b} />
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
