import { cloudflareTest, readD1Migrations } from '@cloudflare/vitest-plugin';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [
    cloudflareTest(async () => ({
      config: './cloudflare.config.ts',
      miniflare: {
        bindings: {
          TEST_MIGRATIONS: await readD1Migrations('../../packages/db/migrations'),
          ACCESS_TEAM_DOMAIN: 'test.cloudflareaccess.com',
          ACCESS_AUD: 'test-audience',
        },
      },
    })),
  ],
  test: { setupFiles: ['./test/setup.ts'] },
});
