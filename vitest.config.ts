import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: { projects: ['apps/admin', 'apps/api', 'apps/web', 'packages/shared', 'packages/ui'] },
});
