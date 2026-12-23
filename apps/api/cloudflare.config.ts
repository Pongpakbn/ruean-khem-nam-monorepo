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
        id: '00000000-0000-0000-0000-000000000000',
      }),
    },
  },
});
