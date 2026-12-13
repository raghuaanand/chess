import { loadRootEnv } from '@chess/env'
import { availableParallelism } from 'node:os'
import { isAbsolute, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

/** Repo root: relative paths in the root .env are relative to it, not to the app folder. */
const ROOT = fileURLToPath(new URL('../../../', import.meta.url))
const fromRoot = (p: string) => (isAbsolute(p) ? p : resolve(ROOT, p))

loadRootEnv(ROOT)

function env(name: string, fallback?: string): string {
  const v = process.env[name] ?? fallback
  if (v === undefined) throw new Error(`${name} is not set`)
  return v
}

export const config = {
  redisUrl: env('REDIS_URL', 'redis://localhost:6380'),
  stockfishPath: fromRoot(env('STOCKFISH_PATH', 'bin/stockfish')),
  /** One engine per core, leaving one core for Node itself. */
  poolSize: Number(process.env['ENGINE_POOL_SIZE'] ?? Math.max(1, availableParallelism() - 1)),
  hashMb: Number(process.env['ENGINE_HASH_MB'] ?? 64),
  reviewDepth: Number(process.env['REVIEW_DEPTH'] ?? 18),
}
