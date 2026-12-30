'use client';

import {
  addDays,
  type BookingActionRequest,
  type BookingDetail,
  type BookingStatus,
  commonFeeOf,
  hasLateMoney,
  hasLateSlip,
  isAutoBooked,
  isMoneyUnchecked,
  isUncheckedLapse,
  METHOD_LABEL,
  needsRefund,
  PAYMENT_LABEL,
  refundOwed,
  type Settings,
  SOURCE_LABEL,
  todayInThailand,
} from '@rkn/shared';
import {
  ActionMenu,
  type ActionMenuItem,
  Alert,
  Button,
  cn,
  DrawerBody,
  DrawerDescription,
  DrawerHeader,
  DrawerTitle,
} from '@rkn/ui';
import { CheckCircleIcon, DatabaseIcon, FlagIcon, HistoryIcon, InfoIcon } from '@rkn/ui/icons';
import Link from 'next/link';
import { useState } from 'react';
import { useBooking, useBookingAction, useItems, useSettings } from '../_lib/api';
import {
  actorName,
  baht,
  dateTime,
  describePeople,
  describeStay,
  guestMessage,
  longDate,
  nightsText,
  reminderMessage,
  shortDate,
  timeLeft,
  useNow,
} from '../_lib/format';
import { type Asking, cancelledByText, nextStep } from '../_lib/nextStep';
import { ActionDialog } from './ActionDialog';
import { EditBookingDrawer } from './BookingDrawer';
import { Header } from './Header';
import { History } from './History';
import { Slips } from './Slips';
import { StepTimeline } from './Timeline';
import {
  Column,
  ConfirmButton,
  copyForGuest,
  done,
  Facts,
  failed,
  Muted,
  Panel,
  PhoneLink,
  ruled,
  Split,
  StatusBadge,
  TextLink,
  Waiting,
  WebBadge,
} from './ui';

const Amount = ({ label, value, warn }: { label: string; value: number; warn?: boolean }) => (
  <div className="flex min-w-0 flex-col items-center rounded-control-md bg-background-subtle p-inset-sm">
    <span className="text-caption text-text-secondary">{label}</span>
    <b className={cn('text-label-lg tabular-nums', warn && 'text-feedback-warning-foreground')}>
      {baht(value)}
    </b>
  </div>
);

/** ช่องที่สามตอบว่ายังต้องรับหรือต้องคืนเท่าไร รายการที่จบแบบไม่ได้มาไม่มีอะไรให้เก็บ */
function Outstanding({ b }: { b: BookingDetail }) {
  if (b.status === 'pending_deposit' || b.status === 'pending_review')
    return <Amount label="มัดจำที่รอรับ" value={b.deposit} warn />;
  if (!['confirmed', 'checked_in', 'checked_out'].includes(b.status)) return null;
  return (
    <Amount
      label={b.balance < 0 ? 'รับเกิน' : 'ค้างเก็บ'}
      value={Math.abs(b.balance)}
      warn={b.balance !== 0}
    />
  );
}

/** ยอดของการจองและเงินทุกก้อน กดผิดถอยได้ทีละรายการจากล่าสุด */
function Money({
  b,
  onVoid,
}: {
  b: BookingDetail;
  onVoid: (paymentId: number) => Promise<unknown>;
}) {
  const last = b.payments.at(-1);
  const commonFee = commonFeeOf(b, b.rates);
  const notes = [
    b.adjustment !== 0 && `${b.adjustment < 0 ? 'ลดให้' : 'คิดเพิ่ม'} ${baht(Math.abs(b.adjustment))}`,
    b.depositWaived && 'ไม่ต้องมัดจำ',
    b.writtenOff > 0 && `ยกยอดค้าง ${baht(b.writtenOff)}`,
    commonFee > 0 && `รวมค่าส่วนกลาง ${baht(commonFee)}`,
    b.extraBedPricePending && 'ยอดรวมยังไม่รวมเตียงเสริม รอราคา',
  ].filter(Boolean);
  return (
    <Panel icon={<DatabaseIcon />} title="เงิน">
      <div className="flex gap-inline-sm [&>*]:flex-1">
        <Amount label="ยอดรวม" value={b.total} />
        <Amount
          label={isMoneyUnchecked(b) ? 'รอเช็กเงินเข้า' : 'รับแล้ว'}
          value={b.paid}
          warn={isMoneyUnchecked(b)}
        />
        <Outstanding b={b} />
      </div>
      {notes.length > 0 && <Muted>{notes.join(' · ')}</Muted>}
      {b.payments.length > 0 && (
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
      )}
    </Panel>
  );
}

const REFUNDED = 'คืนเงินแล้ว';
const REJECTED = 'กลับไปรอมัดจำ เริ่มนับเวลาใหม่แล้ว';
const PROBLEM = { missing: 'หาย', broken: 'เสีย' };
function StayCheckResult({ b }: { b: BookingDetail }) {
  if (!b.check) return null;
  return (
    <Panel
      icon={<CheckCircleIcon />}
      title="เช็กของแล้ว"
      hint={`${dateTime(b.check.at)} ${actorName(b.check.actor)}`}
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
    </Panel>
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

/** เรื่องที่ต้องเตือนของการจองนี้ ไม่มีก็เป็น null */
function noticeOf(b: BookingDetail, now: number) {
  if (b.erased)
    return (
      <Alert tone="info" variant="outline" title="ลบข้อมูลลูกค้าแล้ว">
        เหลือวันที่และยอดเงินไว้คิดรายรับ แก้รายการนี้ไม่ได้อีก
      </Alert>
    );
  if (b.status === 'pending_deposit' && b.holdExpiresAt)
    return (
      <Alert tone="warning" title={`รอมัดจำ ${baht(b.deposit)}`}>
        เหลือเวลา {timeLeft(b.holdExpiresAt, now)} (ถึง {dateTime(b.holdExpiresAt)})
      </Alert>
    );
  if (b.status === 'pending_review')
    return (
      <Alert tone="warning" title={`รอตรวจสลิป ${baht(b.deposit)}`}>
        {b.slipAt !== null && `แนบเมื่อ ${dateTime(b.slipAt)} `}
        {b.source === 'web' && 'ลูกค้าส่งสลิปแล้ว '}วันไม่หลุดเอง ตรวจตอนไหนก็ได้ก่อนวันเข้าพัก
        เช็กยอดเข้าบัญชีแล้วกดรับมัดจำ
        {b.source === 'web' && ' ถ้าไม่พบเงิน โทรหาลูกค้าก่อน'}
      </Alert>
    );
  if (isAutoBooked(b))
    return (
      <Alert tone="info" title={`ระบบยืนยันจากสลิปแล้ว มัดจำ ${baht(b.deposit)}`}>
        {b.slipAt !== null && `แนบเมื่อ ${dateTime(b.slipAt)} `}
        ระบบเห็นแค่ว่าสลิปมี QR และไม่ซ้ำ เช็กยอดเข้าบัญชี ถ้าเข้าแล้วกด “เงินเข้าแล้ว” ถ้าไม่เข้ากด “แจ้งปัญหาสลิป”
        ยังไม่เช็กจะกดเข้าพักไม่ได้
      </Alert>
    );
  if (isMoneyUnchecked(b))
    return (
      <Alert tone="warning" title={`ยกเลิกแล้ว แต่ยังไม่ได้เช็กเงิน ${baht(b.paid)}`}>
        {b.slipAt !== null && `แนบสลิปเมื่อ ${dateTime(b.slipAt)} `}
        เช็กยอดเข้าบัญชีก่อนคืนเงิน ถ้าเข้าแล้วกด “เงินเข้าแล้ว” ถ้าไม่เข้ากด “ไม่พบเงิน”
      </Alert>
    );
  if (hasLateSlip(b))
    return (
      <Alert tone="warning" title={`แนบสลิปหลังวันหลุดไปแล้ว ${baht(b.deposit)}`}>
        เช็กยอดเข้าบัญชี ถ้าพบเงินให้กด “ลูกค้าโอนมาแล้ว” แล้วโทรหาลูกค้าเพื่อย้ายวันหรือคืนเงิน
      </Alert>
    );
  if (isUncheckedLapse(b))
    return (
      <Alert tone="warning" title={`เลยเวลาโอนมัดจำ ${baht(b.deposit)} วันกลับมาว่างแล้ว`}>
        เช็กแชตกับยอดเข้าบัญชีก่อน ถ้าเงินเข้าแล้วให้กด “ลูกค้าโอนมาแล้ว” ถ้าไม่เข้าให้กด “ไม่ได้โอน”
      </Alert>
    );
  if (hasLateMoney(b))
    return (
      <Alert tone="warning" title={`ลูกค้าโอนมาหลังวันหลุดไปแล้ว ${baht(b.paid)}`}>
        ถ้าวันเดิมยังว่างให้กดนำกลับมา ถ้ามีคนจองไปแล้วให้ย้ายไปวันอื่นหรือคืนเงิน
      </Alert>
    );
  if (b.status !== 'cancelled' && b.status !== 'no_show' && needsRefund(b))
    return <Alert tone="warning" title={`รับเงินเกิน ต้องคืนลูกค้า ${baht(refundOwed(b))}`} />;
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
          : `${cancelledByText(b)}${b.cancelReason ? `: ${b.cancelReason}` : ''}`}
      </Alert>
    );
  return null;
}

/** เตือนลูกค้าก่อนเข้าพักได้ตั้งแต่กี่วัน */
const REMIND_DAYS = 3;

/** บรรทัดเดียวว่าตอนนี้อยู่ตรงไหน ใช้เมื่อไม่มีเรื่องต้องเตือน */
function progress(b: BookingDetail, now: number): string {
  if (b.status === 'expired') return 'หมดเวลาโอน วันกลับมาว่างแล้ว';
  if (b.status === 'no_show') return 'ลูกค้าไม่มา วันกลับมาว่างแล้ว';
  if (b.status === 'checked_out')
    return b.writtenOff > 0 ? `ยกยอดค้างแล้ว ${baht(b.writtenOff)}` : 'เก็บเงินครบแล้ว';
  return nextStep(b, now);
}

const STEPS_PASSED: Partial<Record<BookingStatus, number>> = {
  pending_deposit: 1,
  pending_review: 1,
  confirmed: 2,
  checked_in: 3,
  checked_out: 4,
};

/** ผ่านอะไรมาแล้วบ้างและเหลืออะไร รายการที่ไม่ได้มาไม่มีขั้นต่อไป จึงไม่แสดง */
function Steps({ b }: { b: BookingDetail }) {
  const passed = STEPS_PASSED[b.status];
  if (passed === undefined) return null;
  // ประวัติเรียงใหม่สุดก่อน กดผิดแล้วทำใหม่จึงได้เวลาครั้งล่าสุด
  const at = (...actions: string[]) => {
    const found = b.activity.find((a) => actions.includes(a.action));
    // เวลาอยู่ในประวัติแล้ว ตรงนี้บอกแค่วัน มือถือจะได้ไม่ตัดบรรทัด
    return found && shortDate(todayInThailand(found.at));
  };
  const steps = [
    { label: 'จอง', when: at('create') },
    {
      label: b.depositWaived ? 'ไม่ต้องมัดจำ' : 'มัดจำ',
      when:
        at('receive_deposit', 'receive_late', 'waive_deposit') ??
        (b.status === 'pending_review' ? 'รอตรวจสลิป' : passed > 1 ? undefined : 'รอโอน'),
    },
    { label: 'เข้าพัก', when: passed > 2 ? at('check_in') : shortDate(b.checkIn) },
    { label: 'ออก', when: passed > 3 ? at('check_out') : shortDate(b.checkOut) },
  ];
  return (
    <StepTimeline
      label="ขั้นของการจอง"
      steps={steps.map(({ label, when = '' }, i) => ({
        label,
        when,
        state: i < passed ? 'done' : i === passed ? 'current' : 'next',
      }))}
    />
  );
}

const BACK = { href: '/bookings', label: 'การจอง' };

/** รายละเอียดและทุกปุ่มของการจองหนึ่งรายการ ใช้ทั้งหน้าเต็มและ drawer */
export function BookingPanel({ id, inDrawer = false }: { id: string; inDrawer?: boolean }) {
  const now = useNow();
  const booking = useBooking(id);
  const settings = useSettings();
  const items = useItems();
  const act = useBookingAction(id);
  const [asking, setAsking] = useState<Asking | null>(null);
  const [editing, setEditing] = useState(false);
  const b = booking.data;
  const s = settings.data;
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
    return inDrawer ? (
      <>
        <DrawerHeader>
          <DrawerTitle>การจอง</DrawerTitle>
        </DrawerHeader>
        <DrawerBody>{waiting}</DrawerBody>
      </>
    ) : (
      <>
        <Header back={BACK} title="การจอง" />
        {waiting}
      </>
    );
  }

  const send = (input: BookingActionRequest, text: string) =>
    act.mutate(input, { onSuccess: () => done(text), onError: failed });
  const can = (a: string) => (b.actions as string[]).includes(a);
  const today = todayInThailand(now);
  const arrived = today >= b.checkIn;
  const { version } = b;
  const late = hasLateMoney(b);
  const refundable = can('pay_refund') && needsRefund(b);
  const uncheckedEnd = b.status === 'cancelled' && can('reject_slip');
  const toCheck =
    b.status === 'checked_out' && !b.check && !b.erased && items.data?.some((i) => i.inCheck);
  const checkStay = { label: 'เช็กของ', href: `/bookings/${b.id}/check` };
  const unpaid = b.status === 'checked_out' && b.balance > 0 && !b.erased;
  // ขั้นต่อไปของรายการนี้เป็นปุ่มหลักปุ่มเดียว โอนช้ามี 3 ทางให้เลือกเท่ากัน จึงไม่มีปุ่มหลัก
  const next: { label: string; onClick?: () => void; href?: string } | undefined = can(
    'receive_deposit',
  )
    ? { label: 'รับมัดจำแล้ว', onClick: () => setAsking('receive_deposit') }
    : can('confirm_money')
      ? { label: 'เงินเข้าแล้ว', onClick: () => setAsking('confirm_money') }
      : can('check_in') && arrived
        ? { label: 'เข้าพักแล้ว', onClick: () => setAsking('check_in') }
        : can('check_out')
          ? { label: 'ออกแล้ว', onClick: () => setAsking('check_out') }
          : refundable && !late
            ? { label: REFUNDED, onClick: () => setAsking('pay_refund') }
            : unpaid
              ? { label: 'รับเงิน', onClick: () => setAsking('receive_payment') }
              : toCheck
                ? checkStay
                : undefined;
  // ใกล้วันเข้าพักแล้ว ข้อความเตือนมีประโยชน์กว่าใบยืนยัน ใบยืนยันย้ายไปอยู่ในเมนู
  const soon = b.status === 'confirmed' && b.checkIn <= addDays(today, REMIND_DAYS);
  /** ข้อความแจ้งโอนที่ไม่มีเลขบัญชีใช้ไม่ได้ จึงไม่ให้คัดลอก */
  const noBank = b.status === 'pending_deposit' && !s.bankAccountNumber;
  const copyGuest = () => void copyForGuest(guestMessage(b, s));
  const copyReminder = () => void copyForGuest(reminderMessage(b, s));
  const restorable = can('restore') && b.checkOut > today;
  const undo = restorable && ['checked_in', 'checked_out'].includes(b.status);
  const restore = () =>
    send({ action: 'restore', version }, undo ? 'ย้อนกลับแล้ว' : 'นำการจองกลับมาแล้ว');
  const more: ActionMenuItem[] = [
    ...(soon ? [{ label: 'คัดลอกใบยืนยัน', onSelect: copyGuest }] : []),
    ...(can('receive_payment') && !unpaid
      ? [
          {
            label: b.balance > 0 ? 'รับเงิน' : 'เก็บค่าเสียหาย',
            onSelect: () => setAsking('receive_payment'),
          },
        ]
      : []),
    ...(can('write_off')
      ? [{ label: 'ลูกค้าไม่จ่าย ยกยอดค้าง', onSelect: () => setAsking('write_off') }]
      : []),
    ...(can('undo_write_off')
      ? [
          {
            label: 'เปิดยอดค้างที่ยกไว้',
            onSelect: () =>
              send({ action: 'undo_write_off', version }, 'เปิดยอดค้างแล้ว รับเงินได้ตามปกติ'),
          },
        ]
      : []),
    ...(can('waive_deposit')
      ? [{ label: 'ไม่ต้องมัดจำ', onSelect: () => setAsking('waive_deposit') }]
      : []),
    ...(can('extend_hold')
      ? [
          {
            label: 'ต่อเวลาโอน',
            onSelect: () => send({ action: 'extend_hold', version }, 'ต่อเวลาโอนแล้ว'),
          },
        ]
      : []),
    ...(undo ? [{ label: `กดผิด ย้อนไปก่อนเข้าพัก`, onSelect: restore }] : []),
    ...(can('no_show') && arrived
      ? [{ label: 'ลูกค้าไม่มา', onSelect: () => setAsking('no_show') }]
      : []),
    ...(can('cancel')
      ? [{ label: 'ยกเลิกการจอง', destructive: true, onSelect: () => setAsking('cancel') }]
      : []),
  ];
  const other = { variant: 'secondary' } as const;

  const edit = b.editable && !late && (
    <Button variant="secondary" size="sm" onClick={() => setEditing(true)}>
      แก้หรือเลื่อนวัน
    </Button>
  );
  const actions = (
    <div className="flex flex-wrap items-center gap-inline-sm">
      {next &&
        (next.href ? (
          <Button asChild>
            <Link href={next.href}>{next.label}</Link>
          </Button>
        ) : (
          <Button onClick={next.onClick}>{next.label}</Button>
        ))}
      {refundable && next?.label !== REFUNDED && (
        <Button {...other} onClick={() => setAsking('pay_refund')}>
          {REFUNDED}
        </Button>
      )}
      {uncheckedEnd && (
        <ConfirmButton
          {...other}
          size="md"
          title="ไม่พบเงินของสลิปนี้"
          description={`มัดจำ ${baht(b.paid)} ที่ระบบลงไว้จะถูกเอาออก และไม่มียอดต้องคืน ถ้าเงินเข้าทีหลังยังกดลูกค้าโอนมาแล้วได้`}
          confirm="ไม่พบเงิน"
          onConfirm={() =>
            act.mutateAsync({ action: 'reject_slip', version }).then(() => done('บันทึกว่าไม่พบเงินแล้ว'))
          }
        >
          ไม่พบเงิน
        </ConfirmButton>
      )}
      {can('reject_slip') &&
        !uncheckedEnd &&
        (b.source === 'web' || b.status === 'confirmed' ? (
          // ลูกค้าเว็บไม่ได้คุยกับเรามาก่อน กดโดยไม่บอก วันจะหลุดทั้งที่ลูกค้าคิดว่าจองสำเร็จแล้ว
          <ConfirmButton
            {...other}
            size="md"
            title="ติดต่อลูกค้าแล้วหรือยัง"
            description={`${b.status === 'confirmed' ? 'มัดจำที่ระบบลงไว้จะถูกเอาออก และการจองกลับไปรอมัดจำ ' : ''}กดแล้วลูกค้าต้องแนบสลิปใหม่ ถ้าไม่แนบทันเวลา วันจะกลับมาว่างเอง โทรบอกลูกค้าก่อนกด ถ้าโทรไม่ติดให้รอไว้ก่อน`}
            confirm="ติดต่อแล้ว ให้แนบใหม่"
            onConfirm={() =>
              act.mutateAsync({ action: 'reject_slip', version }).then(() => done(REJECTED))
            }
          >
            {b.status === 'confirmed' ? 'แจ้งปัญหาสลิป' : 'สลิปไม่ถูก'}
          </ConfirmButton>
        ) : (
          <Button
            {...other}
            disabled={act.isPending}
            onClick={() => send({ action: 'reject_slip', version }, REJECTED)}
          >
            สลิปไม่ถูก
          </Button>
        ))}
      {can('receive_late') && !late && (
        <Button {...other} onClick={() => setAsking('receive_late')}>
          ลูกค้าโอนมาแล้ว
        </Button>
      )}
      {can('dismiss_slip') && (
        <ConfirmButton
          {...other}
          size="md"
          title="ไม่พบเงินของสลิปนี้"
          description="เรื่องนี้จะหายจากรายการที่ต้องทำ ถ้าเงินเข้าทีหลังยังกดลูกค้าโอนมาแล้วได้"
          confirm="ไม่พบเงิน"
          onConfirm={() =>
            act
              .mutateAsync({ action: 'dismiss_slip', version })
              .then(() => done('บันทึกว่าไม่พบเงินแล้ว'))
          }
        >
          ไม่พบเงิน
        </ConfirmButton>
      )}
      {can('no_transfer') && (
        <ConfirmButton
          {...other}
          size="md"
          title="ลูกค้าไม่ได้โอนใช่ไหม"
          description="เช็กแชตกับยอดเข้าบัญชีก่อนกด เรื่องนี้จะหายจากรายการที่ต้องทำ ถ้าเงินเข้าทีหลังยังกดลูกค้าโอนมาแล้วได้"
          confirm="ไม่ได้โอน"
          onConfirm={() =>
            act.mutateAsync({ action: 'no_transfer', version }).then(() => done('บันทึกว่าไม่ได้โอนแล้ว'))
          }
        >
          ไม่ได้โอน
        </ConfirmButton>
      )}
      {toCheck && next !== checkStay && (
        <Button asChild {...other}>
          <Link href={checkStay.href}>{checkStay.label}</Link>
        </Button>
      )}
      {((b.status === 'pending_deposit' && !noBank) || b.status === 'confirmed') && (
        <Button {...other} onClick={soon ? copyReminder : copyGuest}>
          {soon
            ? 'คัดลอกข้อความเตือนก่อนมา'
            : b.status === 'confirmed'
              ? 'คัดลอกใบยืนยัน'
              : 'คัดลอกข้อความแจ้งโอน'}
        </Button>
      )}
      {b.editable && late && (
        <Button {...other} onClick={() => setEditing(true)}>
          ย้ายไปวันอื่น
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
  const night = (label: string, date: string) => (
    <div className="rounded-control-md border border-border-default p-inset-sm">
      <p className="text-caption text-text-secondary">{label}</p>
      <p className="text-label-lg">{shortDate(date)}</p>
    </div>
  );
  const facts = (
    <>
      <div className="grid grid-cols-2 gap-inline-sm">
        {night('เข้าพัก', b.checkIn)}
        {night('ออก', b.checkOut)}
      </div>
      <Facts
        rows={[
          ['จำนวนคืน', nightsText(b.checkIn, b.checkOut)],
          ['ที่พัก', describeStay(b)],
          ['จำนวนคน', describePeople(b) || 'ยังไม่ได้ใส่'],
          ['จองทาง', SOURCE_LABEL[b.source]],
          !b.erased && [
            'ลูกค้า',
            <TextLink key="customer" href={`/customers/${b.customerId}`}>
              {visits || noShows
                ? `ลูกค้าเก่า${visits ? ` เคยมา ${visits} ครั้ง` : ''}${noShows ? ` เคยไม่มา ${noShows} ครั้ง` : ''}`
                : 'ลูกค้าใหม่'}
            </TextLink>,
          ],
          !!b.note && ['โน้ต', b.note],
        ]}
      />
      <PolicyNote b={b} settings={s} />
    </>
  );
  const about = (
    <>
      <PhoneLink phone={b.phone} /> เลขที่จอง {b.id}
    </>
  );
  const name = (
    <span className="flex flex-wrap items-center gap-inline-sm">
      {b.guestName} <StatusBadge status={b.status} /> <WebBadge source={b.source} />
    </span>
  );
  const missing = (
    <>
      {noBank && (
        <Alert tone="danger" title="ยังไม่ได้ใส่เลขบัญชีรับโอน">
          ลูกค้าจะไม่รู้ว่าต้องโอนไปที่ไหน <TextLink href="/settings?tab=bank">ใส่ในตั้งค่า</TextLink>{' '}
          แล้วกลับมาคัดลอกข้อความ
        </Alert>
      )}
      {soon && !s.siteMap && (
        <Muted>
          ข้อความเตือนยังไม่มีลิงก์แผนที่ <TextLink href="/settings?tab=site">ใส่ในตั้งค่า</TextLink>
        </Muted>
      )}
    </>
  );
  const notice = noticeOf(b, now) ?? <p>{progress(b, now)}</p>;
  const money = (
    <Money
      b={b}
      onVoid={(paymentId) =>
        act
          .mutateAsync({ action: 'void_payment', version, paymentId })
          .then(() => done('เอารายการเงินออกแล้ว'))
      }
    />
  );
  const history = (
    <Panel icon={<HistoryIcon />} title="ประวัติ">
      <History activity={b.activity} />
    </Panel>
  );
  const nextCard = (
    <Panel icon={<FlagIcon />} title={next ? 'ขั้นต่อไป' : 'ตอนนี้'}>
      {notice}
      {actions}
      {missing}
    </Panel>
  );
  const details = (
    <Panel icon={<InfoIcon />} title="รายละเอียด" action={edit}>
      {facts}
    </Panel>
  );

  return (
    <>
      {inDrawer ? (
        <>
          <DrawerHeader>
            <DrawerTitle>{name}</DrawerTitle>
            <DrawerDescription>
              {about} <TextLink href={`/bookings/${b.id}`}>เปิดเต็มจอ</TextLink>
            </DrawerDescription>
          </DrawerHeader>
          <DrawerBody className="relative flex flex-col gap-inline-lg">
            <Steps b={b} />
            {nextCard}
            {money}
            <Slips b={b} />
            {details}
            <StayCheckResult b={b} />
            {history}
          </DrawerBody>
        </>
      ) : (
        <>
          <Header back={BACK} title={name} description={about} />
          <Steps b={b} />
          {nextCard}
          <Split>
            <Column>
              {money}
              {details}
              <StayCheckResult b={b} />
            </Column>
            <Column>
              <Slips b={b} />
              {history}
            </Column>
          </Split>
        </>
      )}
      {asking && <ActionDialog asking={asking} b={b} onClose={() => setAsking(null)} />}
      {editing && <EditBookingDrawer id={b.id} onClose={() => setEditing(false)} />}
    </>
  );
}
