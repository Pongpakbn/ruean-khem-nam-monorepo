'use client';

import { Alert, Field, Input } from '@pongpakbn/ui';
import {
  type BookingActionRequest,
  type BookingDetail,
  isAutoBooked,
  METHOD_LABEL,
  PAYMENT_LABEL,
  type PaymentMethod,
  refundOnCancel,
  refundOwed,
} from '@rkn/shared';
import { useRouter } from 'next/navigation';
import { type ReactNode, useState } from 'react';
import { useBooking, useBookingAction, useItems } from '../_lib/api';
import { baht, dateTime } from '../_lib/format';
import type { Asking } from '../_lib/nextStep';
import { SlipButton } from './Slips';
import { AmountField, Choices, done, FormDialog, Muted } from './ui';

const METHODS = Object.entries(METHOD_LABEL) as [PaymentMethod, string][];

interface AskProps {
  asking: Asking;
  onClose: () => void;
}

/** ถามให้ครบก่อนบันทึก ใช้ทั้งหน้าการจองและแดชบอร์ด */
export function ActionDialog({ asking, b, onClose }: AskProps & { b: BookingDetail }) {
  const router = useRouter();
  const act = useBookingAction(b.id);
  const items = useItems();
  // ลูกค้าเพิ่งออก พาไปเช็กของต่อเลย ไม่ต้องไปหาหน้าเอง
  const checkNext = asking === 'check_out' && !b.check && items.data?.some((i) => i.inCheck);
  const send = (input: BookingActionRequest, text: string) =>
    act.mutate(input, {
      onSuccess: () => {
        onClose();
        done(text);
        if (checkNext) router.push(`/bookings/${b.id}/check`);
      },
    });
  const [kind, setKind] = useState<'balance' | 'damage'>(b.balance > 0 ? 'balance' : 'damage');
  const [amount, setAmount] = useState(() =>
    String(
      asking === 'receive_deposit' || asking === 'receive_late'
        ? b.deposit
        : b.balance > 0
          ? b.balance
          : '',
    ),
  );
  const [method, setMethod] = useState<PaymentMethod>('transfer');
  // ไม่เลือกให้ก่อน กันกดผ่านแล้วบันทึกว่าเก็บเงินทั้งที่ยังไม่ได้เก็บ
  const [collected, setCollected] = useState<PaymentMethod | 'none' | ''>('');
  const [by, setBy] = useState<'guest' | 'us'>('guest');
  const [reason, setReason] = useState('');
  const { version } = b;
  const refund = refundOnCancel(by, b, b.policy);
  const noShowRefund = refundOnCancel('guest', b, { refund: 0 });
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
          <p>
            เช็กยอดเข้าบัญชีก่อนกด
            {b.slipAt !== null && ` ลูกค้าแนบสลิปเมื่อ ${dateTime(b.slipAt)} เวลาโอนต้องใกล้กัน`}
          </p>
          {b.deposit === 0 && (
            <Alert tone="info" title="รายการนี้ไม่มียอดมัดจำ">
              ปิดหน้าต่างนี้ แล้วเลือก “ไม่ต้องมัดจำ” ในเมนูของการจอง
            </Alert>
          )}
          <AmountField label="ยอดที่ได้รับ" value={amount} onChange={setAmount} />
          {methodField}
          <div className="flex flex-wrap items-center justify-between gap-inline-sm">
            <Muted>
              {b.slips.length > 0
                ? `แนบสลิปแล้ว ${b.slips.length} รูป`
                : b.source === 'web'
                  ? 'ลูกค้ายังไม่ได้แนบสลิป'
                  : 'เก็บรูปสลิปไว้ด้วยก็ได้ ไม่บังคับ'}
            </Muted>
            <SlipButton b={b} />
          </div>
        </>
      ),
      submit: () =>
        send(
          { action: 'receive_deposit', version, amount: Number(amount), method },
          'ยืนยันการจองแล้ว',
        ),
      blocked: Number(amount) < 1,
    },
    confirm_money: {
      title: 'เงินเข้าแล้ว',
      button: 'ยืนยันว่าเงินเข้าแล้ว',
      body: (
        <p>
          เช็กใน LINE ธนาคารว่ามีเงินเข้า <b>{baht(b.deposit)}</b> จริง
          {b.slipAt !== null && ` ลูกค้าแนบสลิปเมื่อ ${dateTime(b.slipAt)} เวลาโอนต้องใกล้กัน`}
        </p>
      ),
      submit: () => send({ action: 'confirm_money', version }, 'บันทึกว่าเงินเข้าแล้ว'),
    },
    receive_late: {
      title: 'ลูกค้าโอนมาหลังวันหลุดไปแล้ว',
      button: 'บันทึกเงินที่โอนมา',
      body: (
        <>
          <p>เช็กยอดเข้าบัญชีก่อนกด บันทึกแล้วค่อยเลือกว่าจะใช้วันเดิม ย้ายวัน หรือคืนเงิน</p>
          <AmountField label="ยอดที่ได้รับ" value={amount} onChange={setAmount} />
          {methodField}
        </>
      ),
      submit: () =>
        send(
          { action: 'receive_late', version, amount: Number(amount), method },
          'บันทึกเงินแล้ว เลือกต่อว่าจะใช้วันเดิม ย้ายวัน หรือคืนเงิน',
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
            คืนเงินให้ {b.guestName} <b>{baht(refundOwed(b))}</b>
          </p>
          {methodField}
        </>
      ),
      submit: () => send({ action: 'pay_refund', version, method }, 'บันทึกการคืนเงินแล้ว'),
    },
    write_off: {
      title: 'ยกยอดค้าง',
      button: `ยกยอด ${baht(b.balance)}`,
      body: (
        <>
          <p>
            {b.guestName} จะไม่จ่ายส่วนที่เหลือ <b>{baht(b.balance)}</b>
          </p>
          <Muted>
            ยอดนี้ไม่นับเป็นรายรับ และไม่ต้องตามเก็บอีก กดผิดหรือลูกค้ากลับมาจ่าย เปิดยอดค้างกลับมาได้จนกว่าจะลบข้อมูลลูกค้า
          </Muted>
        </>
      ),
      submit: () => send({ action: 'write_off', version, amount: b.balance }, 'ยกยอดค้างแล้ว'),
    },
    no_show: {
      title: 'ลูกค้าไม่มา',
      button: 'บันทึกว่าไม่มา',
      body: (
        <p>
          ไม่คืนมัดจำ{b.paid > noShowRefund && ` ${baht(b.paid - noShowRefund)}`}{' '}
          และตั้งแต่คืนนี้ไปจะว่างให้คนอื่นจอง
          {noShowRefund > 0 && ` ส่วนที่จ่ายเกินมัดจำ ${baht(noShowRefund)} ต้องคืน`}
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
          {/* ยังไม่กดรับมัดจำ ระบบจึงไม่รู้ว่ามีเงินต้องคืน ยกเลิกเลยแล้วเงินลูกค้าจะเงียบหาย */}
          {b.status === 'pending_review' && (
            <Alert tone="warning" title="ลูกค้าส่งสลิปมาแล้ว เช็กยอดเข้าบัญชีก่อน">
              ถ้าเงินเข้าแล้ว ให้กดรับมัดจำก่อน แล้วค่อยยกเลิก ระบบจะคิดยอดที่ต้องคืนให้
            </Alert>
          )}
          {isAutoBooked(b) && (
            <Alert tone="warning" title="ระบบยืนยันจากสลิปให้เอง เช็กยอดเข้าบัญชีก่อน">
              ถ้าไม่มีเงินเข้า ให้กด “แจ้งปัญหาสลิป” แทนการยกเลิก ไม่อย่างนั้นจะมียอดให้คืนทั้งที่ไม่ได้รับ
            </Alert>
          )}
          <p>
            {b.paid === 0 ? (
              'ยังไม่ได้บันทึกว่ารับเงิน จึงไม่มียอดต้องคืน'
            ) : refund > 0 ? (
              <>
                ต้องคืนเงิน <b>{baht(refund)}</b>
                {refund < b.paid && ` ส่วนมัดจำ ${baht(b.paid - refund)} ไม่คืนตามกติกา`}
              </>
            ) : (
              `ไม่คืนมัดจำ ${baht(b.paid)} ตามกติกา${b.policy.canMove ? ' แต่เลื่อนวันแทนได้' : ''}`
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
      danger={['cancel', 'no_show', 'write_off'].includes(asking)}
      busy={act.isPending}
      blocked={form.blocked}
      error={act.error?.message}
    >
      {form.body}
    </FormDialog>
  );
}

/** เปิดจากหน้าที่มีแค่เลขที่จอง โหลดข้อมูลล่าสุดก่อนถาม ยอดเงินจะได้ไม่เก่า */
export function BookingDialog({ id, ...ask }: AskProps & { id: string }) {
  const booking = useBooking(id, { fresh: true });
  if (booking.data && booking.isFetchedAfterMount)
    return <ActionDialog b={booking.data} {...ask} />;
  if (!booking.error) return null;
  return (
    <FormDialog
      title="เปิดการจองไม่ได้"
      submit="ลองใหม่"
      onSubmit={() => void booking.refetch()}
      onClose={ask.onClose}
      busy={booking.isFetching}
    >
      <p>{booking.error.message}</p>
    </FormDialog>
  );
}
