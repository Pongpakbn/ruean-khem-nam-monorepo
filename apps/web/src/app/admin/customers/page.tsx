'use client';

import type { Customer } from '@rkn/shared';
import Link from 'next/link';
import { useDeferredValue, useState } from 'react';
import { Waiting } from '../_components/ui';
import { useCustomers } from '../_lib/api';
import { baht, phoneText, shortDate } from '../_lib/format';
import { useWide } from '../_lib/useWide';

const visitText = (c: Customer) =>
  [
    c.visits > 0 ? `มาแล้ว ${c.visits} ครั้ง` : 'ยังไม่เคยมา',
    c.upcoming > 0 && `จองไว้ ${c.upcoming}`,
    c.noShows > 0 && `ไม่มา ${c.noShows}`,
    c.cancels > 0 && `ยกเลิก ${c.cancels}`,
  ]
    .filter(Boolean)
    .join(' ');

export default function CustomersPage() {
  const wide = useWide();
  const [search, setSearch] = useState('');
  const q = useDeferredValue(search.trim());
  const customers = useCustomers(q);
  const list = customers.data;
  return (
    <main className="wide">
      <h1>ลูกค้า</h1>
      <div className="filters">
        <label className="field">
          <span className="sr">ค้นหา</span>
          <input
            type="search"
            placeholder="ค้นชื่อหรือเบอร์"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </label>
      </div>
      {!list ? (
        <Waiting error={customers.error} retry={() => void customers.refetch()} />
      ) : list.length === 0 ? (
        <p className="muted pad">{q ? `ไม่พบ "${q}"` : 'ยังไม่มีลูกค้า รายชื่อจะขึ้นเองเมื่อเพิ่มการจอง'}</p>
      ) : wide ? (
        <table className="bookings">
          <thead>
            <tr>
              <th scope="col">ชื่อ</th>
              <th scope="col">เบอร์</th>
              <th scope="col">ประวัติ</th>
              <th scope="col">มาล่าสุด</th>
              <th scope="col" className="number">
                จ่ายแล้วรวม
              </th>
              <th scope="col">โน้ต</th>
            </tr>
          </thead>
          <tbody>
            {list.map((c) => (
              <tr key={c.id}>
                <td>
                  <Link href={`/admin/customers/${c.id}`}>{c.name}</Link>
                </td>
                <td className="nowrap">{phoneText(c.phone)}</td>
                <td>{visitText(c)}</td>
                <td className="nowrap">{c.lastVisit ? shortDate(c.lastVisit) : 'ยังไม่เคย'}</td>
                <td className="number nowrap">{baht(c.spent)}</td>
                <td>{c.note}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <ul className="list todos">
          {list.map((c) => (
            <li key={c.id}>
              <Link href={`/admin/customers/${c.id}`}>
                <span>
                  <b>{c.name}</b>
                  <small>{phoneText(c.phone)}</small>
                  <small>{visitText(c)}</small>
                </span>
                <span className="nowrap">{baht(c.spent)}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
