import { useSyncExternalStore } from 'react';

/** จอคอม กว้างพอให้วางสองคอลัมน์ข้างเมนู ต้องตรงกับ breakpoint lg ของ design system */
const WIDE = '(min-width: 64rem)';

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
