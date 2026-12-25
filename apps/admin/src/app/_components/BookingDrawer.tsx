'use client';

import {
  Drawer,
  DrawerBody,
  DrawerContent,
  DrawerDescription,
  DrawerHeader,
  DrawerTitle,
  EmptyState,
} from '@pongpakbn/ui';
import { type BookingDetail, hasLateMoney } from '@rkn/shared';
import { type ReactNode, useState } from 'react';
import { useBooking, useSettings } from '../_lib/api';
import { BookingForm, type StayDates } from './BookingForm';
import { BookingPanel } from './BookingPanel';
import { Waiting } from './ui';

/** รายละเอียดการจองข้างหน้าเดิม ปิดแล้วอยู่ที่เดิม */
export const BookingDrawer = ({ id, onClose }: { id: string; onClose: () => void }) => (
  <Drawer open onOpenChange={(open) => !open && onClose()}>
    <DrawerContent size="md" aria-describedby={undefined}>
      <BookingPanel key={id} id={id} inDrawer />
    </DrawerContent>
  </Drawer>
);

/** ฟอร์มยาว กรอกค้างไว้แล้วปิดจะถามก่อน ตัว children วาง DrawerBody เอง */
function FormDrawer({
  title,
  description,
  onClose,
  children,
}: {
  title: string;
  description?: string;
  onClose: () => void;
  children: (onDirty: () => void) => ReactNode;
}) {
  const [dirty, setDirty] = useState(false);
  return (
    <Drawer open onOpenChange={(open) => !open && onClose()}>
      <DrawerContent
        size="lg"
        aria-describedby={undefined}
        dirty={dirty}
        onOpenAutoFocus={(e) => {
          // ปกติไปอยู่ที่ปุ่มเดือนก่อน แล้วคำอธิบายปุ่มเด้งขึ้นมาบังปฏิทิน
          e.preventDefault();
          (e.currentTarget as HTMLElement).focus();
        }}
      >
        <DrawerHeader>
          <DrawerTitle>{title}</DrawerTitle>
          {description && <DrawerDescription>{description}</DrawerDescription>}
        </DrawerHeader>
        {children(() => setDirty(true))}
      </DrawerContent>
    </Drawer>
  );
}

export function NewBookingDrawer({
  dates,
  onClose,
  onSaved,
}: {
  /** วันที่เลือกมาจากปฏิทินแล้ว */
  dates?: StayDates | null;
  onClose: () => void;
  onSaved: (b: BookingDetail) => void;
}) {
  const settings = useSettings();
  return (
    <FormDrawer title="เพิ่มการจอง" onClose={onClose}>
      {(onDirty) =>
        settings.data ? (
          <BookingForm settings={settings.data} dates={dates} onSaved={onSaved} onDirty={onDirty} />
        ) : (
          <DrawerBody>
            <Waiting error={settings.error} retry={() => void settings.refetch()} />
          </DrawerBody>
        )
      }
    </FormDrawer>
  );
}

export function EditBookingDrawer({ id, onClose }: { id: string; onClose: () => void }) {
  const settings = useSettings();
  const booking = useBooking(id);
  // จำรุ่นที่เริ่มแก้ไว้ ถ้ามีคนอื่นแก้ระหว่างนี้ api จะเตือนแทนที่จะเขียนทับ
  const [start, setStart] = useState<BookingDetail | null>(null);
  if (!start && booking.data) setStart(booking.data);
  return (
    <FormDrawer
      title={start && hasLateMoney(start) ? 'ย้ายไปวันอื่น' : 'แก้การจอง'}
      description={start?.guestName}
      onClose={onClose}
    >
      {(onDirty) => {
        if (!settings.data || !start)
          return (
            <DrawerBody>
              <Waiting
                error={settings.error ?? booking.error}
                retry={() => {
                  void settings.refetch();
                  void booking.refetch();
                }}
              />
            </DrawerBody>
          );
        if (!start.editable)
          return (
            <DrawerBody>
              <EmptyState title="รายการนี้จบแล้ว แก้ไม่ได้" />
            </DrawerBody>
          );
        return (
          <BookingForm
            settings={settings.data}
            booking={start}
            onSaved={onClose}
            onDirty={onDirty}
          />
        );
      }}
    </FormDrawer>
  );
}
