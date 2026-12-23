import { bindings, defineConfig } from 'cf/config';

export default defineConfig({
  worker: {
    name: 'rkn-api',
    compatibilityDate: '2026-12-01',
    entrypoint: 'src/index.ts',
    // ไม่มีที่อยู่สาธารณะ เรียกได้ผ่าน service binding จาก web และ admin เท่านั้น
    workersDev: false,
    previewUrls: false,
    env: {
      DB: bindings.d1({
        name: 'rkn-dev',
        id: 'd1000000-0000-4000-8000-000000000000',
      }),
      // ใส่ตอนตั้ง Cloudflare Access ใน Phase 4 ถ้ายังว่าง หลังบ้านบนเว็บจริงจะไม่ให้ใครเข้า
      ACCESS_TEAM_DOMAIN: bindings.text<string>(''),
      ACCESS_AUD: bindings.text<string>(''),
    },
  },
});
