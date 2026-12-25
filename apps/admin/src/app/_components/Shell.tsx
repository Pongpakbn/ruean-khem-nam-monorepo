'use client';

import { HomeIcon, MoreHorizontalIcon, PlusIcon } from '@pongpakbn/icons';
import {
  Badge,
  BottomNavigation,
  Button,
  Sidebar,
  SidebarBrand,
  SidebarFrame,
  SidebarGroup,
  SidebarInset,
  SidebarItem,
  Toaster,
} from '@pongpakbn/ui';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { type ReactNode, useState } from 'react';
import { useSettings, useToday } from '../_lib/api';
import { useNow } from '../_lib/format';
import { isCurrent, MAIN, MENU_GROUPS, type MenuHref, MORE } from '../_lib/menu';
import { todosOf } from '../_lib/todos';
import { NewBookingDrawer } from './BookingDrawer';
import { AddBooking } from './Header';
import { BrowserOnly } from './Providers';
import { RouterLink } from './ui';

const HOME_NAME = 'เรือนเข็มน้ำ';

/** ตัวเลขข้างเมนู บอกว่ามีเรื่องค้างอยู่ตรงไหนโดยไม่ต้องเปิดเข้าไปดู */
function useMenuCounts(): Partial<Record<MenuHref, ReactNode>> {
  const t = useToday().data;
  const now = useNow();
  if (!t) return {};
  const count = (n: number, tone: 'warning' | 'danger' | 'neutral') =>
    n > 0 && (
      <Badge tone={tone} size="sm" shape="pill" className="tabular-nums">
        {n}
      </Badge>
    );
  return {
    '/': count(todosOf(t, now).length, 'warning'),
    '/bookings': count(t.waiting.length, 'neutral'),
    '/assets': count(t.repairs.length, 'danger'),
  };
}

function MenuGroups({ pathname }: { pathname: string }) {
  const counts = useMenuCounts();
  return MENU_GROUPS.map((group) => (
    <SidebarGroup key={group.label} label={group.label}>
      {group.items.map(({ href, label, Icon }) => (
        <SidebarItem
          key={href}
          href={href}
          label={label}
          icon={<Icon />}
          badge={counts[href] || undefined}
          current={isCurrent(href, pathname)}
        />
      ))}
    </SidebarGroup>
  ));
}

/** เว็บลูกค้ารับจองเองอยู่หรือเปล่า ต้องรู้ตอนรับสาย */
function WebStatus() {
  const settings = useSettings().data;
  if (!settings) return null;
  return (
    <Link
      href="/settings"
      className="wds-focus-ring flex items-center justify-between gap-inline-sm rounded-control-md border border-border-subtle bg-surface-card p-inset-sm text-body-sm text-text-secondary hover:bg-interactive-hover"
    >
      <span>จองบนเว็บ: {settings.webBooking ? 'เปิด' : 'ปิด (โทรจอง)'}</span>
      <span className="underline underline-offset-2">ตั้งค่า</span>
    </Link>
  );
}

export function Shell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [adding, setAdding] = useState(false);
  return (
    <SidebarFrame
      variant="inset"
      breakpoint="md"
      scroll="document"
      sidebar={
        <Sidebar
          label="เมนูหลัก"
          // เมนูกางเต็มเสมอ ค่าจาก frame จะย่อเองบนจอแคบ และ Cmd+B ก็ย่อได้ทั้งที่ไม่มีปุ่มกางคืน
          collapsed={false}
          header={<SidebarBrand icon={<HomeIcon />} name={HOME_NAME} />}
          action={
            <Button fullWidth iconStart={<PlusIcon size="sm" />} onClick={() => setAdding(true)}>
              เพิ่มการจอง
            </Button>
          }
          footer={
            <BrowserOnly>
              <WebStatus />
            </BrowserOnly>
          }
          linkAs={RouterLink}
        >
          <MenuGroups pathname={pathname} />
        </Sidebar>
      }
    >
      <SidebarInset>
        <div className="flex-1 max-md:above-bottom-nav">
          <AddBooking value={() => setAdding(true)}>
            <BrowserOnly>{children}</BrowserOnly>
          </AddBooking>
        </div>
      </SidebarInset>
      <BottomNavigation
        label="เมนูหลัก"
        linkAs={RouterLink}
        items={[
          ...MAIN.map(({ href, label, Icon }) => ({
            href,
            label,
            icon: <Icon />,
            current: isCurrent(href, pathname),
          })),
          {
            href: '/more',
            label: 'เพิ่มเติม',
            icon: <MoreHorizontalIcon />,
            current: pathname === '/more' || MORE.some(({ href }) => isCurrent(href, pathname)),
          },
        ]}
      />
      {adding && (
        <NewBookingDrawer
          onClose={() => setAdding(false)}
          onSaved={(b) => {
            setAdding(false);
            router.push(`/bookings/${b.id}`);
          }}
        />
      )}
      <Toaster position="bottom-end" />
    </SidebarFrame>
  );
}
