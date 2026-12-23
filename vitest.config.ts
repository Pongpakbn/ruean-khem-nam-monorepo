import { defineConfig } from 'vitest/config';

const DATABASE_URL = process.env.TEST_DATABASE_URL ?? 'postgres://rkn:rkn@127.0.0.1:5433/rkn_test';

export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    env: {
      DATABASE_URL,
      ACCESS_TEAM_DOMAIN: 'test.cloudflareaccess.com',
      ACCESS_AUD: 'test-audience',
    },
    projects: [
      { extends: true, test: { name: 'shared', include: ['src/shared/*.test.ts'] } },
      {
        extends: true,
        test: {
          name: 'api',
          include: ['test/*.test.ts'],
          globalSetup: 'test/global-setup.ts',
          setupFiles: 'test/setup.ts',
          // ทุกไฟล์ใช้ฐานข้อมูลเดียวกัน
          fileParallelism: false,
        },
      },
    ],
  },
});
