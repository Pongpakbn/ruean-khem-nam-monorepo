import { useSyncExternalStore } from 'react';

function useMedia(query: string) {
  return useSyncExternalStore(
    (f) => {
      const m = window.matchMedia(query);
      m.addEventListener('change', f);
      return () => m.removeEventListener('change', f);
    },
    () => window.matchMedia(query).matches,
    () => false,
  );
}

/** จอคอม กว้างพอให้วางสองคอลัมน์ข้างเมนู ต้องตรงกับ breakpoint lg ของ design system */
export const useWide = () => useMedia('(min-width: 64rem)');

/** จอที่ DataTable ของ design system เปลี่ยนตารางเป็นรายการ ต้องเป็นค่าเดียวกัน */
export const usePhone = () => useMedia('(max-width: 40rem)');
