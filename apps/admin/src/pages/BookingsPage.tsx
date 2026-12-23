import { useDeferredValue, useState } from 'react';
import { useBookings } from '../api';
import { BookingRow } from '../BookingRow';
import { useNow } from '../format';
import { Link } from '../router';
import { Choices, Waiting } from '../ui';

const GROUPS = [
  ['active', 'กำลังมา'],
  ['past', 'ผ่านไปแล้ว'],
  ['ended', 'ไม่ได้มา'],
] as const;
type Group = (typeof GROUPS)[number][0];
const ENDED = ['expired', 'cancelled', 'no_show'];

export function BookingsPage() {
  const now = useNow();
  const [group, setGroup] = useState<Group>('active');
  const [search, setSearch] = useState('');
  const q = useDeferredValue(search.trim());
  const upcoming = useBookings('upcoming', q);
  const past = useBookings('past', q);
  const all = [...(upcoming.data ?? []), ...(past.data ?? [])];
  const rows = {
    active: upcoming.data?.filter((b) => !ENDED.includes(b.status)),
    past: past.data?.filter((b) => !ENDED.includes(b.status)),
    ended:
      upcoming.data &&
      past.data &&
      all
        .filter((b) => ENDED.includes(b.status))
        .sort((a, b) => b.checkIn.localeCompare(a.checkIn)),
  };
  const shown = rows[group];
  const failed = upcoming.error ?? past.error;

  return (
    <main className="narrow">
      <div className="title">
        <h1>การจอง</h1>
        <Link className="button primary" href="/bookings/new">
          เพิ่มการจอง
        </Link>
      </div>
      <label className="field">
        <span className="sr">ค้นหา</span>
        <input
          type="search"
          placeholder="ค้นชื่อ เบอร์ หรือเลขที่จอง"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </label>
      <Choices
        label="กลุ่ม"
        value={group}
        onChange={setGroup}
        options={GROUPS.map(
          ([k, text]) => [k, rows[k]?.length ? `${text} ${rows[k].length}` : text] as const,
        )}
      />
      {!shown ? (
        <Waiting
          error={failed}
          retry={() => {
            void upcoming.refetch();
            void past.refetch();
          }}
        />
      ) : shown.length ? (
        <ul className="list">
          {shown.map((b) => (
            <BookingRow key={b.id} b={b} now={now} />
          ))}
        </ul>
      ) : (
        <p className="muted pad">{q ? `ไม่พบ "${q}" ในกลุ่มนี้` : 'ไม่มีรายการในกลุ่มนี้'}</p>
      )}
    </main>
  );
}
