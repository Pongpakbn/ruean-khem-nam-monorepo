import { bindings, defineConfig } from 'cf/config';

export default defineConfig({
  worker: {
    name: 'rkn-admin',
    compatibilityDate: '2026-12-01',
    entrypoint: 'src/worker.ts',
    assets: {
      notFoundHandling: 'single-page-application',
      runWorkerFirst: ['/api/*'],
    },
    env: {
      API: bindings.worker({
        worker: 'rkn-api',
        exportName: 'AdminApi',
      }),
    },
  },
});
