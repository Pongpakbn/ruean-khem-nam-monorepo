import { applyD1Migrations, type D1Migration } from 'cloudflare:test';
import { env } from 'cloudflare:workers';
import { beforeEach } from 'vitest';

await applyD1Migrations(
  env.DB,
  (env as unknown as { TEST_MIGRATIONS: D1Migration[] }).TEST_MIGRATIONS,
);

beforeEach(async () => {
  await env.DB.batch(
    ['nights', 'activity_log', 'bookings', 'customers', 'holidays', 'settings'].map((t) =>
      env.DB.prepare(`delete from ${t}`),
    ),
  );
});
