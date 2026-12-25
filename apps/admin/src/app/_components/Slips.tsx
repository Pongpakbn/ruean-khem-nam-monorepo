'use client';

import { ImageIcon } from '@pongpakbn/icons';
import { Badge, Button } from '@pongpakbn/ui';
import { type BookingDetail, MAX_SLIPS, type SlipCheck } from '@rkn/shared';
import { useRef } from 'react';
import { useAttachSlip, useRemoveSlip } from '../_lib/api';
import { baht, dateTime } from '../_lib/format';
import { ConfirmButton, done, failed, Muted, Panel, Photo } from './ui';

/** ผลตรวจ QR ในรูป QR บอกแค่ว่าเป็นสลิป ไม่บอกว่าเงินเข้าหรือยอดถูก */
const CHECK: Record<SlipCheck, { text: string; tone: 'neutral' | 'warning' | 'danger' }> = {
  found: { text: 'พบ QR ของสลิป', tone: 'neutral' },
  not_found: { text: 'ไม่พบ QR ของสลิป', tone: 'warning' },
  reused: { text: 'สลิปนี้ใช้กับการจองอื่นแล้ว', tone: 'danger' },
  rejected: { text: 'เคยกดว่าสลิปไม่ถูก', tone: 'danger' },
};

const checking = (b: BookingDetail) => b.status === 'pending_review' || b.slipAt !== null;

/** ปุ่มเล็กเลือกรูป ไม่ใช้กล่องลากวางใหญ่ เพราะสลิปไม่บังคับ */
export function SlipButton({ b }: { b: BookingDetail }) {
  const input = useRef<HTMLInputElement>(null);
  const attach = useAttachSlip(b.id);
  if (!b.editable || b.slips.length >= MAX_SLIPS) return null;
  const text = b.status === 'pending_deposit' ? 'แนบสลิปแล้ว หยุดนับเวลาโอนให้แล้ว' : 'แนบสลิปแล้ว';
  return (
    <>
      <Button
        variant="secondary"
        size="sm"
        loading={attach.isPending}
        onClick={() => input.current?.click()}
      >
        แนบรูปสลิป
      </Button>
      <input
        ref={input}
        type="file"
        accept="image/*"
        hidden
        aria-label="รูปสลิป"
        onChange={(e) => {
          const file = e.target.files?.[0];
          // ล้างไว้ เลือกรูปเดิมซ้ำหลังส่งไม่ผ่านจะได้ทำงาน
          e.target.value = '';
          if (file) attach.mutate(file, { onSuccess: () => done(text), onError: failed });
        }}
      />
    </>
  );
}

export function Slips({ b }: { b: BookingDetail }) {
  const remove = useRemoveSlip(b.id);
  if (b.slips.length === 0 && !b.editable) return null;
  return (
    <Panel icon={<ImageIcon />} title="สลิป" action={<SlipButton b={b} />}>
      {b.slips.length === 0 ? (
        <Muted>
          {b.source === 'web'
            ? 'ยังไม่มีรูป ลูกค้าแนบเองจากหน้าการจองบนเว็บ'
            : 'ยังไม่มีรูป ไม่บังคับ เก็บไว้เป็นหลักฐานเท่านั้น'}
        </Muted>
      ) : (
        <>
          {checking(b) && (
            <p>
              ต้องได้ <b className="text-label-lg">{baht(b.deposit)}</b> เทียบทั้งยอดและเวลากับเงินเข้าใน
              LINE ธนาคาร
            </p>
          )}
          <ul className="grid grid-cols-2 gap-inline-md sm:grid-cols-3">
            {b.slips.map((s, i) => (
              <li key={s.id} className="flex flex-col items-start gap-stack-xs">
                <Photo id={s.id} alt={`สลิป ${dateTime(s.createdAt)}`} />
                <Muted>แนบ {dateTime(s.createdAt)}</Muted>
                {s.check && <Badge tone={CHECK[s.check].tone}>{CHECK[s.check].text}</Badge>}
                <ConfirmButton
                  aria-label={`เอาสลิปรูปที่ ${i + 1} ออก`}
                  title="เอารูปสลิปออก"
                  description={`รูปนี้จะถูกลบ เอากลับมาไม่ได้${b.status === 'pending_review' && b.slips.length === 1 ? ' การจองจะกลับไปรอมัดจำ เริ่มนับเวลาโอนใหม่' : ''}`}
                  confirm="ลบรูป"
                  onConfirm={() => remove.mutateAsync(s.id)}
                >
                  เอาออก
                </ConfirmButton>
              </li>
            ))}
          </ul>
          <Muted>ระบบลบรูปเองหลังลูกค้าออก 90 วัน</Muted>
        </>
      )}
    </Panel>
  );
}
