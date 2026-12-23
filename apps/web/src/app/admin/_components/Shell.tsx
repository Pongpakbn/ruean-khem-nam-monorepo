'use client';

import { HomeIcon, MoreHorizontalIcon } from '@pongpakbn/icons';
import { useTheme } from '@pongpakbn/themes';
import {
  BottomNavigation,
  cn,
  type LinkComponent,
  Sidebar,
  SidebarBrand,
  SidebarFrame,
  SidebarGroup,
  SidebarInset,
  SidebarItem,
  SidebarTrigger,
  ThemeToggle,
  Toaster,
  useSidebarFrame,
} from '@pongpakbn/ui';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';
import { isCurrent, MAIN, MENU, MORE } from '../_lib/menu';

/** ลิงก์ของ Next.js รับ href ได้กว้างกว่าที่ design system กำหนดไว้ */
export const RouterLink = Link as unknown as LinkComponent;

/** หน้าที่ใช้ design system แล้ว หน้าอื่นยังใช้ admin.css ใต้ .old */
const MOVED = ['/admin', '/admin/more'];

export function ThemeButton() {
  const { resolvedMode, setMode } = useTheme();
  return <ThemeToggle value={resolvedMode} onChange={setMode} />;
}

function Brand() {
  const { collapsed } = useSidebarFrame();
  return (
    <div
      className={cn(
        'flex w-full items-center gap-inline-xs',
        collapsed ? 'flex-col' : 'justify-between',
      )}
    >
      <SidebarBrand icon={<HomeIcon />} name="เรือนเข็มน้ำ" />
      <SidebarTrigger />
    </div>
  );
}

export function Shell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  return (
    <SidebarFrame
      variant="inset"
      breakpoint="md"
      scroll="document"
      storageKey="rkn:sidebar-collapsed"
      sidebar={
        <Sidebar label="เมนูหลัก" header={<Brand />} footer={<ThemeButton />} linkAs={RouterLink}>
          <SidebarGroup>
            {MENU.map(({ href, label, Icon }) => (
              <SidebarItem
                key={href}
                href={href}
                label={label}
                icon={<Icon />}
                current={isCurrent(href, pathname)}
              />
            ))}
          </SidebarGroup>
        </Sidebar>
      }
    >
      <SidebarInset>
        <div className={cn('flex-1 max-md:above-bottom-nav', !MOVED.includes(pathname) && 'old')}>
          {children}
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
            href: '/admin/more',
            label: 'เพิ่มเติม',
            icon: <MoreHorizontalIcon />,
            current:
              pathname === '/admin/more' || MORE.some(({ href }) => isCurrent(href, pathname)),
          },
        ]}
      />
      <Toaster position="top-center" />
    </SidebarFrame>
  );
}
