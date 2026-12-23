import type { BookingView } from '@rkn/shared';
import Link from 'next/link';
import { baht, describeStay, nightsText, phoneText, shortDate } from '../_lib/format';
import { nextStep } from '../_lib/nextStep';
import { StatusTag } from './ui';

/** รายการจองบนจอคอม กดตรงไหนของแถวก็เปิดได้ เพราะลิงก์ที่ชื่อขยายเต็มแถว */
export function BookingTable({ bookings, now }: { bookings: BookingView[]; now: number }) {
  return (
    <table className="bookings">
      <thead>
        <tr>
          <th scope="col">เข้าพัก</th>
          <th scope="col">ผู้จอง</th>
          <th scope="col">เบอร์</th>
          <th scope="col">ที่พัก</th>
          <th scope="col" className="number">
            ยอดรวม
          </th>
          <th scope="col">สถานะ</th>
          <th scope="col">ถัดไป</th>
        </tr>
      </thead>
      <tbody>
        {bookings.map((b) => (
          <tr key={b.id}>
            <td className="nowrap">
              {shortDate(b.checkIn)}
              <small>{nightsText(b.checkIn, b.checkOut)}</small>
            </td>
            <td>
              <Link href={`/admin/bookings/${b.id}`}>{b.guestName}</Link>
              <small>{b.id}</small>
            </td>
            <td className="nowrap">{phoneText(b.phone)}</td>
            <td>{describeStay(b)}</td>
            <td className="number nowrap">{baht(b.total)}</td>
            <td className="nowrap">
              <StatusTag status={b.status} />
            </td>
            <td>{nextStep(b, now)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
