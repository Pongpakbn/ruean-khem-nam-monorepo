'use client';

import { useEffect } from 'react';

/**
 * ลิงก์ในหน้า เช่น #dates สร้างประวัติที่ Next.js ไม่รู้จัก กดย้อนกลับจากหน้าอื่นมาที่นั่น
 * URL จะเปลี่ยนแต่หน้าไม่เปลี่ยน จึงให้ Next.js จดประวัตินั้นไว้ด้วย
 */
export function HashHistory() {
  useEffect(() => {
    const keep = () => {
      if (!window.history.state) window.history.replaceState(null, '', window.location.href);
    };
    window.addEventListener('hashchange', keep);
    return () => window.removeEventListener('hashchange', keep);
  }, []);
  return null;
}
