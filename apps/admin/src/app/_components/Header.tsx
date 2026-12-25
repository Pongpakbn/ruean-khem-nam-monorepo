'use client';

import { PlusIcon } from '@pongpakbn/icons';
import { useTheme } from '@pongpakbn/themes';
import { Button, PageHeader, ThemeToggle } from '@pongpakbn/ui';
import { type ComponentProps, createContext, type ReactNode, use } from 'react';
import { Bell } from './Bell';
import { RouterLink } from './ui';

/** เปิดฟอร์มจองจากหน้าไหนก็ได้ Shell เป็นคนวาดฟอร์ม */
export const AddBooking = createContext<() => void>(() => {});

function ThemeButton() {
  const { resolvedMode, setMode } = useTheme();
  return <ThemeToggle value={resolvedMode} onChange={setMode} />;
}

/**
 * หัวของทุกหน้าเป็นแถวเดียว: ชื่อหน้าซ้าย สีหน้าจอกับกระดิ่งขวา
 * หน้าที่มี tabs ปุ่มเฉพาะหน้าลงไปอยู่ท้ายแถว tabs
 * หน้าย่อย (มี back) เหลือแค่ปุ่มของหน้านั้น ไม่มีสีหน้าจอ กระดิ่ง และปุ่มจอง
 */
export function Header({
  back,
  action,
  tabs,
  ...page
}: Pick<ComponentProps<typeof PageHeader>, 'title' | 'description' | 'tabs'> & {
  /** หน้าย่อยกลับไปหน้าที่พามา */
  back?: { href: string; label: string };
  action?: ReactNode;
}) {
  const addBooking = use(AddBooking);
  return (
    <PageHeader
      {...page}
      className="mb-0 sm:[&>div]:items-start"
      back={back && { ...back, as: RouterLink }}
      action={
        <div className="flex flex-wrap items-center justify-end gap-inline-sm">
          {!back && (
            <>
              <ThemeButton />
              <Bell />
            </>
          )}
          {!tabs && action}
          {/* จอกว้างมีปุ่มนี้ในเมนูซ้ายแล้ว */}
          {!back && (
            <Button
              size="sm"
              className="md:hidden"
              iconStart={<PlusIcon size="sm" />}
              onClick={addBooking}
            >
              จอง
            </Button>
          )}
        </div>
      }
      tabs={
        tabs && (
          <div className="flex w-full flex-wrap items-center justify-between gap-inline-sm">
            {tabs}
            {action}
          </div>
        )
      }
    />
  );
}
