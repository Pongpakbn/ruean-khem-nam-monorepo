import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { defineProject } from 'vitest/config';

export default defineProject({
  test: {
    name: 'api',
    include: ['test/*.test.ts'],
    globalSetup: './test/global-setup.ts',
    setupFiles: './test/setup.ts',
    // ทุกไฟล์ใช้ฐานข้อมูลเดียวกัน
    fileParallelism: false,
    env: {
      DATABASE_URL: process.env.TEST_DATABASE_URL ?? 'postgres://rkn:rkn@127.0.0.1:5434/rkn_test',
      // ไม่ให้เทสต์ไปแตะไฟล์สำรองจริง
      BACKUP_DIR: join(tmpdir(), `rkn-test-backups-${process.pid}`),
      ACCESS_TEAM_DOMAIN: 'test.cloudflareaccess.com',
      ACCESS_AUD: 'test-audience',
    },
  },
});
