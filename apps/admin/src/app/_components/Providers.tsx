'use client';

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { type ReactNode, useState, useSyncExternalStore } from 'react';
import { ApiError } from '../_lib/api';

const createClient = () =>
  new QueryClient({
    defaultOptions: {
      queries: {
        // มีคนใช้พร้อมกันหลายเครื่อง ดึงข้อมูลใหม่เป็นระยะและทุกครั้งที่กลับมาเปิดหน้า
        refetchInterval: 30_000,
        staleTime: 5_000,
        retry: (count, error) =>
          count < 2 && !(error instanceof ApiError && error.code !== 'offline'),
      },
    },
  });

const never = () => () => {};

/** หลังบ้านขึ้นกับวันนี้และข้อมูลสด จึงวาดเนื้อหาในเบราว์เซอร์เท่านั้น ไม่ให้วันที่ตอน build ค้างอยู่ในหน้า */
export function BrowserOnly({ children }: { children: ReactNode }) {
  const inBrowser = useSyncExternalStore(
    never,
    () => true,
    () => false,
  );
  return inBrowser && children;
}

export function Providers({ children }: { children: ReactNode }) {
  const [client] = useState(createClient);
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}
