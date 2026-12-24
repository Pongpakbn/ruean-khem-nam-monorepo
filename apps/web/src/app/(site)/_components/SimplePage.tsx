import { ArrowLeftIcon } from '@pongpakbn/icons';
import Link from 'next/link';
import type { ReactNode } from 'react';

/** หน้าที่ไม่มีภาพเต็มจอ มีแค่ทางกลับหน้าแรกกับเนื้อหาคอลัมน์เดียว */
export const SimplePage = ({ children }: { children: ReactNode }) => (
  <div className="band min-h-svh py-inset-lg">
    <div className="mx-auto grid max-w-prose gap-stack-lg">
      <Link
        href="/"
        className="wds-focus-ring inline-flex min-h-touch-target items-center gap-inline-xs justify-self-start rounded-control-sm nav-brand"
      >
        <ArrowLeftIcon size="sm" />
        เรือนเข็มน้ำ
      </Link>
      {children}
    </div>
  </div>
);
