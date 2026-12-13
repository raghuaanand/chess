import { existsSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { parseEnv } from 'node:util'

/**
 * Load the repo-root `.env` and let it OVERRIDE variables already in the environment.
 *
 * Why: developer machines often export a global DATABASE_URL / REDIS_URL for other projects, and
 * `node --env-file` / Next.js never override existing variables, so the app would silently talk to
 * the wrong database. In production there is no `.env` file, so real environment variables win there.
 *
 * Call it first thing in every entry point (servers, workers, scripts, next.config).
 */
export function loadRootEnv(start: string = process.cwd()): string | null {
  const file = findRootEnv(start)
  if (!file) return null
  const values = parseEnv(readFileSync(file, 'utf8'))
  for (const [k, v] of Object.entries(values)) {
    if (v !== undefined && v !== '') process.env[k] = v
  }
  return file
}

/** Walk up from `start` to the folder holding pnpm-workspace.yaml and return its `.env`, if any. */
export function findRootEnv(start: string): string | null {
  let dir = start
  for (;;) {
    if (existsSync(join(dir, 'pnpm-workspace.yaml'))) {
      const f = join(dir, '.env')
      return existsSync(f) ? f : null
    }
    const up = dirname(dir)
    if (up === dir) return null
    dir = up
  }
}
