import { defineConfig } from '@playwright/test';

const port = 4173;
export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 30_000,
  fullyParallel: true,
  workers: 4,
  use: { baseURL: `http://localhost:${port}`, channel: 'chromium', viewport: { width: 1280, height: 720 } },
  webServer: { command: `node scripts/serve.mjs ${port}`, url: `http://localhost:${port}` },
});
