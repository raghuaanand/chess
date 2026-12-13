import { defineConfig } from 'vitest/config'

/**
 * Tests ALWAYS use the project's docker compose services. The shell on the dev machine may export
 * DATABASE_URL / REDIS_URL for unrelated databases, so these are set here unconditionally (never read from
 * the environment), and test/setup.ts refuses to run if anything else is in effect.
 */
export const TEST_DATABASE_URL = 'postgresql://chess:chess@localhost:5433/chess'
export const TEST_REDIS_URL = 'redis://localhost:6380'

export default defineConfig({
  test: {
    // Integration tests share one Redis/Postgres: run files one at a time.
    fileParallelism: false,
    testTimeout: 20_000,
    hookTimeout: 30_000,
    env: { DATABASE_URL: TEST_DATABASE_URL, REDIS_URL: TEST_REDIS_URL },
    setupFiles: ['./test/setup.ts'],
  },
})
