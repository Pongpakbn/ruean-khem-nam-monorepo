'use client';

import { Button } from '@pongpakbn/ui';
import type { Activity } from '@rkn/shared';
import { useState } from 'react';
import { actorName, dateTime, describeActivity } from '../_lib/format';
import { EventTimeline, TimelineEvent } from './Timeline';
import { Muted } from './ui';

const LIMIT = 5;

/** ใครทำอะไรกับการจองเมื่อไร ใหม่สุดก่อน */
export function History({ activity }: { activity: Activity[] }) {
  const [all, setAll] = useState(false);
  const shown = all ? activity : activity.slice(0, LIMIT);
  return (
    <>
      <EventTimeline>
        {shown.map((a, i) => {
          const { title, detail } = describeActivity(a);
          return (
            <TimelineEvent key={a.id} last={i === shown.length - 1}>
              <p className="text-label-md">{title}</p>
              {detail && <p className="break-words text-body-sm">{detail}</p>}
              <Muted>
                {dateTime(a.at)} {actorName(a.actor)}
              </Muted>
            </TimelineEvent>
          );
        })}
      </EventTimeline>
      {activity.length > LIMIT && (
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
