'use client';

import {
  Button,
  Modal,
  ModalBody,
  ModalClose,
  ModalContent,
  ModalDescription,
  ModalFooter,
  ModalHeader,
  ModalTitle,
  Radio,
  RadioGroup,
} from '@pongpakbn/ui';
import { addDays, baht, type PublicSite, WEB_MAX_NIGHTS } from '@rkn/shared';
import Link from 'next/link';
import { useState } from 'react';
import { longDate, nightsText } from '../_lib/dates';
import { bookingHref } from '../_lib/stay';

/** ยืนยันคืนที่แตะและเลือกจำนวนคืน ก่อนไปหน้ากรอกข้อมูล */
export function NightDialog({
  night,
  max,
  checking,
  prices,
  onClose,
  onCloseAutoFocus,
}: {
  night: string;
  /** พักต่อกันได้กี่คืนเท่าที่รู้ */
  max: number;
  /** ยังรอข้อมูลคืนถัดไป */
  checking: boolean;
  prices: PublicSite['prices'];
  onClose: () => void;
  onCloseAutoFocus: (event: Event) => void;
}) {
  const [wanted, setWanted] = useState(1);
  const nights = Math.min(wanted, max);
  const checkOut = addDays(night, nights);
  return (
    <Modal open onOpenChange={(open) => !open && onClose()}>
      <ModalContent size="sm" onCloseAutoFocus={onCloseAutoFocus}>
        <ModalHeader>
          <ModalTitle>{longDate(night)}</ModalTitle>
          <ModalDescription aria-live="polite">
            ออก {longDate(checkOut)} ({nightsText(night, checkOut)})
          </ModalDescription>
        </ModalHeader>
        <ModalBody className="grid content-start gap-stack-md">
          <RadioGroup
            legend="พักกี่คืน"
            variant="card"
            orientation="horizontal"
            value={String(nights)}
            onValueChange={(v) => setWanted(Number(v))}
          >
            {Array.from({ length: max }, (_, i) => (
              <Radio key={i} value={String(i + 1)} label={`${i + 1} คืน`} />
            ))}
          </RadioGroup>
          <p role="status" className="text-body-sm text-text-secondary">
            {checking ? 'กำลังเช็กคืนถัดไป' : `พักเกิน ${WEB_MAX_NIGHTS} คืน กรุณาโทรหาเรา`}
          </p>
          <div className="grid gap-stack-xs border-t border-border-subtle pt-inset-md">
            <p className="text-label-md">ราคาเริ่มต้นต่อคืน</p>
            <dl className="grid gap-stack-xs tabular-nums">
              <div className="flex justify-between gap-inline-md">
                <dt>บ้านพัก</dt>
                <dd>{baht(prices.cabinPrice)}</dd>
              </div>
              <div className="flex justify-between gap-inline-md">
                <dt>ลานกางเต็นท์ คนละ</dt>
                <dd>{baht(prices.campPrice)}</dd>
              </div>
            </dl>
            {prices.campPeakMinimum > prices.campPrice && (
              <p className="text-body-sm text-text-secondary">
                ถ้ากางเต็นท์อย่างเดียว คืนศุกร์ เสาร์ และวันหยุดเริ่มที่ {baht(prices.campPeakMinimum)} ต่อคืน
              </p>
            )}
          </div>
        </ModalBody>
        <ModalFooter>
          <ModalClose asChild>
            <Button variant="secondary">ดูวันอื่น</Button>
          </ModalClose>
          <Button asChild>
            <Link href={bookingHref(night, nights)}>จองวันที่เลือก</Link>
          </Button>
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
}
