import type { BookingView } from '@rkn/shared';
import Link from 'next/link';
import { describeStay, nightsText, shortDate } from '../_lib/format';
import { nextStep } from '../_lib/nextStep';
import { StatusTag } from './ui';

export function BookingRow({
  b,
  now,
  onOpen,
}: {
  b: BookingView;
  now: number;
  /** เปิดในหน้าเดิมแทนการเปลี่ยนหน้า */
  onOpen?: (id: string) => void;
}) {
  return (
    <li>
      <Link
        href={`/admin/bookings/${b.id}`}
        className="booking"
        onClick={(e) => {
          // กดค้างปุ่มเพื่อเปิดแท็บใหม่ยังใช้ได้
          if (!onOpen || e.metaKey || e.ctrlKey || e.shiftKey) return;
          e.preventDefault();
          onOpen(b.id);
        }}
      >
        <span className="date">
          <b>{Number(b.checkIn.slice(8))}</b>
          {shortDate(b.checkIn).split(' ').pop()}
        </span>
        <span>
          <strong>{b.guestName}</strong> <StatusTag status={b.status} />
          <small>
            {describeStay(b)}, {nightsText(b.checkIn, b.checkOut)}
          </small>
          <small>{nextStep(b, now)}</small>
        </span>
      </Link>
    </li>
  );
}
