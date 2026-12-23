import { addDays, addMonths, todayInThailand } from '@rkn/shared';
import { useState } from 'react';
import { ApiError, messageOf, useBookings, useCalendar, useCloseDays, useOpenDays } from '../api';
import { BookingRow } from '../BookingRow';
import { nightsText, shortDate, useNow } from '../format';
import { MonthGrid, monthRange, monthStart, type NightRange, pickNight } from '../MonthGrid';
import { Link, navigate, useLocation } from '../router';
import { ErrorText, Sheet, useToast, Waiting } from '../ui';

const REASONS = ['น้ำหลาก', 'ซ่อมแซม', 'ใช้เอง'];

function CloseSheet({ range, onDone }: { range: NightRange; onDone: (closed: boolean) => void }) {
  const [reason, setReason] = useState('');
  const close = useCloseDays();
  const blocking = close.error instanceof ApiError ? close.error.bookings : undefined;
  return (
    <Sheet title="ปิดรับจอง" onClose={() => onDone(false)}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          close.mutate({ ...range, reason }, { onSuccess: () => onDone(true) });
        }}
      >
        <p>
          คืนวันที่ {shortDate(range.from)}
          {range.to !== range.from && ` ถึง ${shortDate(range.to)}`} จะจองไม่ได้
        </p>
        <div className="chips">
          {REASONS.map((r) => (
            <button key={r} type="button" aria-pressed={reason === r} onClick={() => setReason(r)}>
              {r}
            </button>
          ))}
        </div>
        <label className="field">
          เหตุผล
          <input value={reason} maxLength={200} onChange={(e) => setReason(e.target.value)} />
        </label>
        <ErrorText>{close.error && messageOf(close.error)}</ErrorText>
        {blocking?.map((b) => (
          <Link key={b.id} href={`/bookings/${b.id}`}>
            เปิดการจองของ {b.guestName}
          </Link>
        ))}
        <button type="submit" className="primary" disabled={!reason.trim() || close.isPending}>
          ปิดรับจอง
        </button>
      </form>
    </Sheet>
  );
}

export function CalendarPage() {
  const now = useNow();
  const today = todayInThailand(now);
  const { searchParams } = useLocation();
  const asked = searchParams.get('month');
  const month = asked && /^\d{4}-(0[1-9]|1[0-2])$/.test(asked) ? `${asked}-01` : monthStart(today);
  // โหลดเผื่อเดือนข้าง ๆ เพื่อเลือกช่วงข้ามเดือนได้
  const calendar = useCalendar(addMonths(month, -1), monthRange(addMonths(month, 1)).to);
  const upcoming = useBookings('upcoming');
  const open = useOpenDays();
  const toast = useToast();
  const [picked, setPicked] = useState<(NightRange & { closed: boolean }) | null>(null);
  const [closing, setClosing] = useState(false);

  const taken = new Map(calendar.data?.nights.map((n) => [n.night, n]));
  const isClosed = (night: string) => !!taken.get(night)?.closedReason;
  const isFree = (night: string) => night >= today && !taken.has(night);

  const active = upcoming.data?.filter((b) =>
    ['pending_deposit', 'pending_review', 'confirmed', 'checked_in'].includes(b.status),
  );
  const waiting = active?.filter((b) => b.status.startsWith('pending'));
  const next = active?.filter((b) => !b.status.startsWith('pending')).slice(0, 5);

  return (
    <main className="split">
      <h1 className="sr">ปฏิทิน</h1>
      <div>
        <MonthGrid
          month={month}
          onMonth={(m) => navigate(`/?month=${m.slice(0, 7)}`, { replace: true })}
          calendar={calendar.data}
          today={today}
          range={picked}
          canPick={(night, t) => !!t?.bookingId || night >= today}
          onPick={(night, t) => {
            if (t?.bookingId) return navigate(`/bookings/${t.bookingId}`);
            const closed = !!t?.closedReason;
            const previous = picked?.closed === closed ? picked : null;
            const range = pickNight(previous, night, closed ? isClosed : isFree);
            setPicked(range && { ...range, closed });
          }}
        />
        {calendar.isError && (
          <Waiting error={calendar.error} retry={() => void calendar.refetch()} />
        )}
        <ul className="legend" aria-label="ความหมายของสี">
          <li className="pending_deposit">รอมัดจำ</li>
          <li className="confirmed">จองแล้ว</li>
          <li className="checked_in">เข้าพัก</li>
          <li className="closed">ปิด</li>
          <li className="holiday">วันหยุด</li>
        </ul>
      </div>
      <div>
        {!!waiting?.length && (
          <section>
            <h2>รอมัดจำ</h2>
            <ul className="list">
              {waiting.map((b) => (
                <BookingRow key={b.id} b={b} now={now} />
              ))}
            </ul>
          </section>
        )}
        <section>
          <h2>กลุ่มต่อไป</h2>
          {!next ? (
            <Waiting error={upcoming.error} retry={() => void upcoming.refetch()} />
          ) : next.length ? (
            <ul className="list">
              {next.map((b) => (
                <BookingRow key={b.id} b={b} now={now} />
              ))}
            </ul>
          ) : (
            <p className="muted">ยังไม่มีกลุ่มที่ยืนยันแล้ว แตะวันว่างในปฏิทินเพื่อเพิ่มการจอง</p>
          )}
        </section>
      </div>
      {picked && (
        <div className="actionbar">
          <p>
            {picked.closed ? (
              <>
                <b>ปิดอยู่: {taken.get(picked.from)?.closedReason}</b>
                <small>
                  {shortDate(picked.from)}
                  {picked.to !== picked.from && ` ถึง ${shortDate(picked.to)}`}
                </small>
              </>
            ) : (
              <>
                <b>
                  เข้า {shortDate(picked.from)} ออก {shortDate(addDays(picked.to, 1))}
                </b>
                <small>
                  {picked.from === picked.to
                    ? '1 คืน แตะคืนสุดท้ายถ้าพักหลายคืน'
                    : nightsText(picked.from, addDays(picked.to, 1))}
                </small>
              </>
            )}
          </p>
          {picked.closed ? (
            <button
              type="button"
              className="primary"
              disabled={open.isPending}
              onClick={() =>
                open.mutate(
                  { from: picked.from, to: picked.to },
                  {
                    onSuccess: () => {
                      toast('เปิดรับจองแล้ว');
                      setPicked(null);
                    },
                    onError: (e) => toast(messageOf(e)),
                  },
                )
              }
            >
              เปิดรับจอง
            </button>
          ) : (
            <>
              <button type="button" onClick={() => setClosing(true)}>
                ปิดวัน
              </button>
              <Link
                className="button primary"
                href={`/bookings/new?in=${picked.from}&out=${addDays(picked.to, 1)}`}
              >
                เพิ่มการจอง
              </Link>
            </>
          )}
        </div>
      )}
      {closing && picked && (
        <CloseSheet
          range={{ from: picked.from, to: picked.to }}
          onDone={(closed) => {
            setClosing(false);
            if (!closed) return;
            setPicked(null);
            toast('ปิดรับจองแล้ว');
          }}
        />
      )}
    </main>
  );
}
