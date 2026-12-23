'use client';

import {
  ActionMenu,
  type ActionMenuItem,
  Alert,
  Button,
  type ButtonProps,
  Field,
  Input,
  PageHeader,
  SectionCard,
} from '@pongpakbn/ui';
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
import { type ReactNode, useState } from 'react';
import {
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
  describeStay,
  guestMessage,
  longDate,
  nightsText,
  phoneText,
  shortDate,
  timeLeft,
  useNow,
} from '../_lib/format';
import { History } from './History';
import {
  AmountField,
  Choices,
  Column,
  ConfirmButton,
  done,
  Facts,
  FormDialog,
  failed,
  Muted,
  Photo,
  PhotoField,
  RouterLink,
  ruled,
  Split,
  StatusBadge,
  TextLink,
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

function ActionDialog({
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
        ยอดที่ต้องเก็บ <b>{baht(b.balance)}</b>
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
          <AmountField label="ยอดที่ได้รับ" value={amount} onChange={setAmount} />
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
            label={kind === 'balance' ? 'ยอดที่ได้รับ' : 'ค่าเสียหายที่เก็บได้'}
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
          <Field label="เหตุผล" markOptional>
            <Input value={reason} maxLength={500} onChange={(e) => setReason(e.target.value)} />
          </Field>
        </>
      ),
      submit: () => send({ action: 'cancel', version, by, reason }, 'ยกเลิกแล้ว วันกลับมาว่าง'),
    },
  };
  const form = forms[asking];
  return (
    <FormDialog
      title={form.title}
      submit={form.button}
      onSubmit={form.submit}
      onClose={onClose}
      danger={asking === 'cancel' || asking === 'no_show'}
      busy={busy}
      blocked={form.blocked}
      error={error?.message}
    >
      {form.body}
    </FormDialog>
  );
}

/** เงินทุกก้อนของการจองนี้ กดผิดถอยได้ทีละรายการจากล่าสุด */
function Payments({
  b,
  onVoid,
}: {
  b: BookingDetail;
  onVoid: (paymentId: number) => Promise<unknown>;
}) {
  if (b.payments.length === 0) return null;
  const last = b.payments.at(-1);
  return (
    <SectionCard title="เงิน">
      <ul className={ruled}>
        {b.payments.map((p) => (
          <li
            key={p.id}
            className="flex items-center justify-between gap-inline-md py-inset-sm first:pt-0 last:pb-0"
          >
            <span>
              {PAYMENT_LABEL[p.kind]}
              <Muted>
                {shortDate(p.paidOn)} {METHOD_LABEL[p.method]}
              </Muted>
            </span>
            <span className="flex items-center gap-inline-sm">
              {p === last && b.actions.includes('void_payment') && (
                <ConfirmButton
                  aria-label={`เอารายการ${PAYMENT_LABEL[p.kind]}ออก`}
                  title={`เอารายการ${PAYMENT_LABEL[p.kind]}ออก`}
                  description={`${baht(p.amount)} จะหายจากการจองนี้และจากยอดเดือน ใช้เมื่อกดผิด`}
                  confirm="เอาออก"
                  onConfirm={() => onVoid(p.id)}
                >
                  เอาออก
                </ConfirmButton>
              )}
              <b className="text-label-lg tabular-nums">
                {p.kind === 'refund' ? `−${baht(p.amount)}` : baht(p.amount)}
              </b>
            </span>
          </li>
        ))}
      </ul>
    </SectionCard>
  );
}

function Slips({ b }: { b: BookingDetail }) {
  const attach = useAttachSlip(b.id);
  const remove = useRemoveSlip(b.id);
  if (b.slips.length === 0 && !b.editable) return null;
  return (
    <SectionCard title="สลิป" description="ระบบลบรูปเองหลังลูกค้าออก 90 วัน">
      {b.slips.length > 0 && (
        <ul className="grid grid-cols-2 gap-inline-md sm:grid-cols-3">
          {b.slips.map((s, i) => (
            <li key={s.id} className="flex flex-col items-start gap-stack-xs">
              <Photo id={s.id} alt={`สลิป ${dateTime(s.createdAt)}`} />
              <ConfirmButton
                aria-label={`เอาสลิปรูปที่ ${i + 1} ออก`}
                title="เอารูปสลิปออก"
                description="รูปนี้จะถูกลบ เอากลับมาไม่ได้"
                confirm="ลบรูป"
                onConfirm={() => remove.mutateAsync(s.id)}
              >
                เอาออก
              </ConfirmButton>
            </li>
          ))}
        </ul>
      )}
      {b.editable && b.slips.length < 5 && (
        <PhotoField
          label="แนบรูปสลิป"
          busy={attach.isPending}
          onPick={(file) =>
            attach.mutate(file, { onSuccess: () => done('แนบสลิปแล้ว'), onError: failed })
          }
        />
      )}
    </SectionCard>
  );
}

const PROBLEM = { missing: 'หาย', broken: 'เสีย' };
function StayCheckResult({ b }: { b: BookingDetail }) {
  if (!b.check) return null;
  return (
    <SectionCard
      title="เช็กของแล้ว"
      description={`${dateTime(b.check.at)} ${actorName(b.check.actor)}`}
    >
      {b.check.issues.length === 0 ? (
        <p>ของครบ ไม่มีอะไรเสีย</p>
      ) : (
        <ul className="flex flex-col gap-stack-sm">
          {b.check.issues.map((i) => (
            <li key={i.itemId}>
              {i.name} {PROBLEM[i.problem]} {i.quantity}
              {i.note && <Muted>{i.note}</Muted>}
            </li>
          ))}
        </ul>
      )}
    </SectionCard>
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
  return <Muted>{text}</Muted>;
}

const refundText = (b: BookingDetail) =>
  !b.refundDue
    ? 'ไม่มียอดต้องคืน'
    : b.refundedOn
      ? `คืนเงินแล้ว ${baht(b.refundDue)} เมื่อ ${shortDate(b.refundedOn)}`
      : `ต้องคืนเงิน ${baht(b.refundDue)}`;

function Notice({ b, now }: { b: BookingDetail; now: number }) {
  if (b.status === 'pending_deposit' && b.holdExpiresAt)
    return (
      <Alert tone="warning" title={`รอมัดจำ ${baht(b.deposit)}`}>
        เหลือเวลา {timeLeft(b.holdExpiresAt, now)} (ถึง {dateTime(b.holdExpiresAt)})
      </Alert>
    );
  if (b.status === 'pending_review')
    return (
      <Alert tone="warning" title={`รอตรวจสลิป ${baht(b.deposit)}`}>
        เช็กยอดเข้าบัญชีแล้วกดรับมัดจำ วันยังกันไว้ให้จนกว่าจะตรวจ
      </Alert>
    );
  if (b.status === 'checked_out' && b.balance > 0)
    return <Alert tone="warning" title={`ยังเก็บเงินไม่ครบ ขาด ${baht(b.balance)}`} />;
  if (b.status === 'cancelled' || (b.status === 'no_show' && b.refundDue))
    return (
      <Alert
        tone={needsRefund(b) ? 'warning' : 'info'}
        variant={needsRefund(b) ? 'subtle' : 'outline'}
        title={refundText(b)}
      >
        {b.status === 'no_show'
          ? 'ส่วนที่จ่ายเกินมัดจำ'
          : `${b.cancelledBy === 'us' ? 'เราเป็นฝ่ายปิด' : 'ลูกค้ายกเลิก'}${b.cancelReason ? `: ${b.cancelReason}` : ''}`}
      </Alert>
    );
  return null;
}

/** รายละเอียดและทุกปุ่มของการจองหนึ่งรายการ ใช้ทั้งหน้าเต็มและข้างปฏิทินบนจอคอม */
export function BookingPanel({ id, onClose }: { id: string; onClose?: () => void }) {
  const now = useNow();
  const booking = useBooking(id);
  const settings = useSettings();
  const items = useItems();
  const act = useBookingAction(id);
  const [asking, setAsking] = useState<Asking | null>(null);
  const b = booking.data;
  const s = settings.data;
  const close = onClose && (
    <Button variant="ghost" size="sm" onClick={onClose}>
      ปิด
    </Button>
  );
  const back = { href: '/admin/bookings', label: 'การจอง', as: RouterLink };
  if (!b || !s) {
    const waiting = (
      <Waiting
        error={booking.error ?? settings.error}
        retry={() => {
          void booking.refetch();
          void settings.refetch();
        }}
      />
    );
    return onClose ? (
      <SectionCard title="การจอง" action={close}>
        {waiting}
      </SectionCard>
    ) : (
      <>
        <PageHeader className="mb-0" back={back} title="การจอง" />
        {waiting}
      </>
    );
  }

  const send: Send = (input, text) =>
    act.mutate(input, {
      onSuccess: () => {
        setAsking(null);
        done(text);
      },
      onError: (e) => {
        if (!asking) failed(e);
      },
    });
  const ask = (a: Asking) => {
    act.reset();
    setAsking(a);
  };
  const can = (a: string) => (b.actions as string[]).includes(a);
  const today = todayInThailand(now);
  const arrived = today >= b.checkIn;
  const { version } = b;
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(guestMessage(b, s));
      done('คัดลอกแล้ว วางในแชตของลูกค้าได้เลย');
    } catch {
      failed(new Error('คัดลอกไม่ได้ ลองเปิดในเบราว์เซอร์อื่น'));
    }
  };

  // ขั้นต่อไปของรายการนี้เป็นปุ่มหลักปุ่มเดียว
  const next: { label: string; onClick?: () => void; href?: string } | undefined = can(
    'receive_deposit',
  )
    ? { label: 'รับมัดจำแล้ว', onClick: () => ask('receive_deposit') }
    : can('pay_refund') && needsRefund(b)
      ? { label: 'คืนเงินแล้ว', onClick: () => ask('pay_refund') }
      : can('check_in') && arrived
        ? { label: 'เข้าพักแล้ว', onClick: () => ask('check_in') }
        : can('check_out')
          ? { label: 'ออกแล้ว', onClick: () => ask('check_out') }
          : b.status === 'checked_out' && !b.check && items.data?.some((i) => i.inCheck)
            ? { label: 'เช็กของ', href: `/admin/bookings/${b.id}/check` }
            : undefined;
  const restorable = can('restore') && b.checkOut > today;
  const undo = restorable && ['checked_in', 'checked_out'].includes(b.status);
  const restore = () =>
    send({ action: 'restore', version }, undo ? 'ย้อนกลับแล้ว' : 'นำการจองกลับมาแล้ว');
  const more: ActionMenuItem[] = [
    ...(can('waive_deposit') ? [{ label: 'ไม่ต้องมัดจำ', onSelect: () => ask('waive_deposit') }] : []),
    ...(can('extend_hold')
      ? [
          {
            label: 'ต่อเวลาโอน',
            onSelect: () => send({ action: 'extend_hold', version }, 'ต่อเวลาโอนแล้ว'),
          },
        ]
      : []),
    ...(undo ? [{ label: `กดผิด ย้อนไปก่อนเข้าพัก`, onSelect: restore }] : []),
    ...(can('no_show') && arrived ? [{ label: 'ลูกค้าไม่มา', onSelect: () => ask('no_show') }] : []),
    ...(can('cancel')
      ? [{ label: 'ยกเลิกการจอง', destructive: true, onSelect: () => ask('cancel') }]
      : []),
  ];
  const size: ButtonProps['size'] = onClose ? 'sm' : 'md';
  const other = { variant: 'secondary', size } as const;

  const actions = (
    <div className="flex flex-wrap items-center gap-inline-sm">
      {next &&
        (next.href ? (
          <Button asChild size={size}>
            <Link href={next.href}>{next.label}</Link>
          </Button>
        ) : (
          <Button size={size} onClick={next.onClick}>
            {next.label}
          </Button>
        ))}
      {can('reject_slip') && (
        <Button
          {...other}
          disabled={act.isPending}
          onClick={() => send({ action: 'reject_slip', version }, 'กลับไปรอมัดจำ เริ่มนับเวลาใหม่แล้ว')}
        >
          สลิปไม่ถูก
        </Button>
      )}
      {can('receive_payment') && (
        <Button {...other} onClick={() => ask('receive_payment')}>
          รับเงิน
        </Button>
      )}
      {(b.status === 'pending_deposit' || b.status === 'confirmed') && (
        <Button {...other} onClick={() => void copy()}>
          คัดลอกข้อความส่งลูกค้า
        </Button>
      )}
      {b.editable && (
        <Button asChild {...other}>
          <Link href={`/admin/bookings/${b.id}/edit`}>แก้หรือเลื่อนวัน</Link>
        </Button>
      )}
      {restorable && !undo && (
        <Button {...other} disabled={act.isPending} onClick={restore}>
          นำกลับมา
        </Button>
      )}
      {more.length > 0 && <ActionMenu label="ทำอย่างอื่นกับการจองนี้" items={more} align="start" />}
    </div>
  );
  const { visits, noShows } = b.history;
  const facts = (
    <>
      <Facts
        rows={[
          ['เข้าพัก', longDate(b.checkIn)],
          ['ออก', `${longDate(b.checkOut)} (${nightsText(b.checkIn, b.checkOut)})`],
          ['ที่พัก', describeStay(b)],
          !!b.note && ['โน้ต', b.note],
          ['ยอดรวม', `${baht(b.total)}${b.extraBedPricePending ? ' ยังไม่รวมเตียงเสริม รอราคา' : ''}`],
          [
            'มัดจำ',
            b.depositWaived
              ? 'ไม่ต้องมัดจำ'
              : b.depositPaid > 0
                ? `รับแล้ว ${baht(b.depositPaid)}`
                : `${baht(b.deposit)} ยังไม่ได้รับ`,
          ],
          ['confirmed', 'checked_in', 'checked_out'].includes(b.status) && [
            b.balance < 0 ? 'รับเกิน' : 'เก็บอีก',
            <b key="balance">{baht(Math.abs(b.balance))}</b>,
          ],
          [
            'ลูกค้า',
            <TextLink key="customer" href={`/admin/customers/${b.customerId}`}>
              {visits || noShows
                ? `ลูกค้าเก่า${visits ? ` เคยมา ${visits} ครั้ง` : ''}${noShows ? ` เคยไม่มา ${noShows} ครั้ง` : ''}`
                : 'ลูกค้าใหม่'}
            </TextLink>,
          ],
        ]}
      />
      <PolicyNote b={b} settings={s} />
    </>
  );
  const about = (
    <>
      <a
        href={`tel:${b.phone}`}
        className="wds-focus-ring rounded-control-sm text-text-link underline underline-offset-2"
      >
        โทร {phoneText(b.phone)}
      </a>{' '}
      เลขที่จอง {b.id}
    </>
  );
  const name = (
    <span className="flex flex-wrap items-center gap-inline-sm">
      {b.guestName} <StatusBadge status={b.status} />
    </span>
  );
  const noBank = b.status === 'pending_deposit' && !s.bankAccountNumber && (
    <Muted>
      ข้อความส่งลูกค้ายังไม่มีเลขบัญชี <TextLink href="/admin/settings?tab=bank">ใส่ในตั้งค่า</TextLink>
    </Muted>
  );
  const payments = (
    <Payments
      b={b}
      onVoid={(paymentId) =>
        act
          .mutateAsync({ action: 'void_payment', version, paymentId })
          .then(() => done('เอารายการเงินออกแล้ว'))
      }
    />
  );
  const history = (
    <SectionCard title="ประวัติ">
      <History activity={b.activity} />
    </SectionCard>
  );

  return (
    <>
      {onClose ? (
        <Column>
          <SectionCard title={name} description={about} action={close}>
            <Notice b={b} now={now} />
            {actions}
            {noBank}
            {facts}
          </SectionCard>
          <Slips b={b} />
          {payments}
          <StayCheckResult b={b} />
          {history}
        </Column>
      ) : (
        <>
          <PageHeader className="mb-0" back={back} title={name} description={about} />
          <Notice b={b} now={now} />
          {actions}
          {noBank}
          <Split>
            <Column>
              <SectionCard title="รายละเอียด">{facts}</SectionCard>
              {payments}
              <StayCheckResult b={b} />
            </Column>
            <Column>
              <Slips b={b} />
              {history}
            </Column>
          </Split>
        </>
      )}
      {asking && (
        <ActionDialog
          asking={asking}
          b={b}
          send={send}
          busy={act.isPending}
          error={act.error}
          onClose={() => setAsking(null)}
        />
      )}
    </>
  );
}
