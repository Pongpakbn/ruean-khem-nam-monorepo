import Link from 'next/link';
import { type BookingView, daysBetween, todayInThailand } from '@/shared';
import { baht, describeStay, nightsText, shortDate, timeLeft } from '../_lib/format';
import { StatusTag } from './ui';

function when(b: BookingView, now: number): string {
  if (b.status === 'pending_deposit' && b.holdExpiresAt)
    return `มัดจำ ${baht(b.deposit)} เหลือเวลา ${timeLeft(b.holdExpiresAt, now)}`;
  if (b.status === 'confirmed') {
    const days = daysBetween(todayInThailand(now), b.checkIn);
    if (days === 0) return `เข้าพักวันนี้ เก็บอีก ${baht(b.balance)}`;
    if (days === 1) return `เข้าพักพรุ่งนี้ เก็บอีก ${baht(b.balance)}`;
    return days > 0 ? `อีก ${days} วัน เก็บอีก ${baht(b.balance)}` : 'เลยวันเข้าพักแล้ว';
  }
  if (b.status === 'checked_in')
    return `ออก ${shortDate(b.checkOut)}${b.balance > 0 ? ` ยอดที่ต้องเก็บ ${baht(b.balance)}` : ''}`;
  if (b.refundDue) return `ต้องคืนมัดจำ ${baht(b.refundDue)}`;
  return `ยอดรวม ${baht(b.total)}`;
}

export function BookingRow({ b, now }: { b: BookingView; now: number }) {
  return (
    <li>
      <Link href={`/admin/bookings/${b.id}`} className="booking">
        <span className={`date ${b.status}`}>
          <b>{Number(b.checkIn.slice(8))}</b>
          {shortDate(b.checkIn).split(' ').pop()}
        </span>
        <span>
          <strong>{b.guestName}</strong> <StatusTag status={b.status} />
          <small>
            {describeStay(b)}, {nightsText(b.checkIn, b.checkOut)}
          </small>
          <small>{when(b, now)}</small>
        </span>
      </Link>
    </li>
  );
}
