'use client';

import { BellIcon } from '@pongpakbn/icons';
import { Badge, IconButton, Popover, PopoverContent, PopoverTrigger } from '@pongpakbn/ui';
import Link from 'next/link';
import { useState } from 'react';
import { useToday } from '../_lib/api';
import { useNow } from '../_lib/format';
import { systemNotices, todosOf } from '../_lib/todos';
import { Muted, ruled } from './ui';

/** กล่องยาวกว่านี้ล้นจอมือถือ ที่เหลือดูต่อที่แดชบอร์ด */
const LIMIT = 5;

/** เรื่องที่ยังค้างชุดเดียวกับแดชบอร์ด ทำเสร็จแล้วหายเอง จึงไม่มีการกดว่าอ่านแล้ว */
export function Bell() {
  const [open, setOpen] = useState(false);
  const now = useNow();
  const today = useToday();
  const t = today.data;
  const items = t
    ? [
        ...systemNotices(t).map((n) => ({ ...n, href: '/' })),
        ...todosOf(t, now).map((d) => ({
          key: d.key,
          href: d.href,
          title: d.title,
          detail: `${d.tag} · ${d.detail}`,
        })),
      ]
    : [];
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <IconButton
          variant="ghost"
          tooltip={false}
          label={items.length ? `การแจ้งเตือน ${items.length} เรื่อง` : 'การแจ้งเตือน'}
          icon={
            <span className="relative inline-flex">
              <BellIcon />
              {items.length > 0 && (
                <Badge
                  aria-hidden="true"
                  tone="warning"
                  emphasis="solid"
                  size="sm"
                  className="-top-inset-md absolute left-1/2 tabular-nums"
                >
                  {items.length}
                </Badge>
              )}
            </span>
          }
        />
      </PopoverTrigger>
      <PopoverContent align="end" className="w-prose">
        <p className="text-heading-sm">
          {items.length ? `รอคุณจัดการ ${items.length} เรื่อง` : 'รอคุณจัดการ'}
        </p>
        {!t ? (
          <Muted>{today.isError ? 'โหลดการแจ้งเตือนไม่ได้' : 'กำลังโหลด'}</Muted>
        ) : items.length === 0 ? (
          <Muted>ไม่มีเรื่องค้าง</Muted>
        ) : (
          <ul className={ruled}>
            {items.slice(0, LIMIT).map((item) => (
              <li key={item.key}>
                <Link
                  href={item.href}
                  onClick={() => setOpen(false)}
                  className="wds-focus-ring block rounded-control-sm py-inset-sm hover:underline"
                >
                  <span className="block text-label-md">{item.title}</span>
                  <span className="block break-words text-body-sm text-text-secondary">
                    {item.detail}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
        {items.length > LIMIT && (
          <Link
            href="/"
            onClick={() => setOpen(false)}
            className="wds-focus-ring rounded-control-sm text-body-sm text-text-link underline underline-offset-2"
          >
            ดูอีก {items.length - LIMIT} เรื่องที่แดชบอร์ด
          </Link>
        )}
      </PopoverContent>
    </Popover>
  );
}
