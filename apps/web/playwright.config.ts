import { defineConfig, devices } from '@playwright/test'

/**
 * Two-player end-to-end tests. Needs the stack running: `docker compose up -d`, then web (3000),
 * realtime (4000) and the analysis worker (`ENGINE_POOL_SIZE=2 pnpm --filter @chess/analysis start`).
 * E2E_CHANNEL=chrome uses the installed Google Chrome instead of Playwright's bundled Chromium.
 */
export default defineConfig({
  testDir: './e2e',
  timeout: 180_000,
  expect: { timeout: 15_000 },
  fullyParallel: false,
  workers: 1,
  reporter: [['list']],
  use: {
    baseURL: process.env['E2E_BASE_URL'] ?? 'http://localhost:3000',
    trace: 'retain-on-failure',
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'], ...(process.env['E2E_CHANNEL'] ? { channel: process.env['E2E_CHANNEL'] } : {}) },
    },
  ],
})
