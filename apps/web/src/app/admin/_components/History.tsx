'use client';

import { Button } from '@pongpakbn/ui';
import type { Activity } from '@rkn/shared';
import { useState } from 'react';
import { actorName, dateTime, describeActivity } from '../_lib/format';
import { Muted, TextLink } from './ui';

/** ใครทำอะไรเมื่อไร ใหม่สุดก่อน */
export function History({
  activity,
  limit = 5,
  withBooking = false,
}: {
  activity: Activity[];
  limit?: number;
  withBooking?: boolean;
}) {
  const [all, setAll] = useState(false);
  return (
    <>
      <ol className="flex flex-col gap-stack-md">
        {(all ? activity : activity.slice(0, limit)).map((a) => {
          const { title, detail } = describeActivity(a);
          return (
            <li key={a.id}>
              <p className="text-label-md">
                {title}
                {withBooking && a.bookingId && (
                  <>
                    {' '}
                    <TextLink href={`/admin/bookings/${a.bookingId}`}>{a.bookingId}</TextLink>
                  </>
                )}
              </p>
              {detail && <p className="break-words text-body-sm">{detail}</p>}
              <Muted>
                {dateTime(a.at)} {actorName(a.actor)}
              </Muted>
            </li>
          );
        })}
      </ol>
      {activity.length > limit && (
        <Button
          variant="ghost"
          size="sm"
          className="self-start"
          aria-expanded={all}
          onClick={() => setAll(!all)}
        >
          {all ? 'ย่อประวัติ' : `ดูทั้งหมด ${activity.length} รายการ`}
        </Button>
      )}
    </>
  );
}
