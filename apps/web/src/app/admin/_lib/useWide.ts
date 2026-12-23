import { useSyncExternalStore } from 'react';

/** จอคอม กว้างพอให้วางสองคอลัมน์ข้างเมนู ต้องตรงกับ media query ใน admin.css */
const WIDE = '(min-width: 1100px)';

const subscribe = (f: () => void) => {
  const m = window.matchMedia(WIDE);
  m.addEventListener('change', f);
  return () => m.removeEventListener('change', f);
};

export const useWide = () =>
  useSyncExternalStore(
    subscribe,
    () => window.matchMedia(WIDE).matches,
    () => false,
  );
