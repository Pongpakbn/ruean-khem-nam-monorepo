import { cn, List, ListItem } from '@pongpakbn/ui';
import type { BookingView } from '@rkn/shared';
import { describeStay, nightsText, shortDate } from '../_lib/format';
import { nextStep } from '../_lib/nextStep';
import { RouterLink, ruled, StatusBadge } from './ui';

export function BookingList({ bookings, now }: { bookings: BookingView[]; now: number }) {
  return (
    <List divided={false} className={cn(ruled, '[&_li>*]:px-inset-lg [&_li>*]:py-inset-md')}>
      {bookings.map((b) => (
        <ListItem
          key={b.id}
          href={`/bookings/${b.id}`}
          linkAs={RouterLink}
          title={b.guestName}
          description={
            <>
              <span className="block">
                {shortDate(b.checkIn)}, {nightsText(b.checkIn, b.checkOut)}, {describeStay(b)}
              </span>
              <span className="block">{nextStep(b, now)}</span>
            </>
          }
          meta={<StatusBadge status={b.status} />}
          chevron={false}
        />
      ))}
    </List>
  );
}
