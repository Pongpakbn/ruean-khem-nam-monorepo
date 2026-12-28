import type { NextConfig } from 'next';

export default {
  poweredByHeader: false,
  transpilePackages: ['@rkn/shared', '@rkn/ui'],
  // ไม่ให้ Next.js สร้างไฟล์ AGENTS.md เองทุกครั้งที่รัน
  agentRules: false,
  experimental: { agentUpgrade: false },
  // ปุ่มของ Next.js ตอนพัฒนาบังเมนูล่างบนจอมือถือ
  devIndicators: false,
  headers: async () => [
    {
      source: '/:path*',
      headers: [
        { key: 'X-Content-Type-Options', value: 'nosniff' },
        { key: 'Referrer-Policy', value: 'same-origin' },
        // ห้ามเว็บอื่นเอาหน้าเราไปซ้อนเพื่อหลอกให้กดปุ่ม
        { key: 'Content-Security-Policy', value: "frame-ancestors 'none'" },
      ],
    },
  ],
} satisfies NextConfig;
