import type { Redis } from 'ioredis'

/**
 * Versioned JSON documents in a Redis hash { v, s }. `casSet` writes only if the version is unchanged,
 * which makes every state change atomic across instances (compare-and-set; spec 04 "version counter").
 */
const CAS_LUA = `
local v = redis.call('HGET', KEYS[1], 'v') or '0'
if v ~= ARGV[1] then return 0 end
redis.call('HSET', KEYS[1], 'v', tostring(tonumber(v) + 1), 's', ARGV[2])
local ttl = tonumber(ARGV[3])
if ttl > 0 then redis.call('PEXPIRE', KEYS[1], ttl) else redis.call('PERSIST', KEYS[1]) end
return 1
`

export interface Versioned<T> {
  version: number
  doc: T
}

export async function casGet<T>(redis: Redis, key: string): Promise<Versioned<T> | null> {
  const [v, s] = await redis.hmget(key, 'v', 's')
  if (v == null || s == null) return null
  return { version: Number(v), doc: JSON.parse(s) as T }
}

/** Returns true if written. expectedVersion 0 = create (key must not exist). ttlMs 0 = no expiry. */
export async function casSet<T>(redis: Redis, key: string, expectedVersion: number, doc: T, ttlMs = 0): Promise<boolean> {
  const r = await redis.eval(CAS_LUA, 1, key, String(expectedVersion), JSON.stringify(doc), String(ttlMs))
  return r === 1
}

export type UpdateStep<T, R> =
  | { write: T; result: R; ttlMs?: number }
  | { skip: true; result: R }

/**
 * Read → compute → compare-and-set, retried on conflicts. `fn` must be pure apart from its return value:
 * side effects (emits, queues) happen after the write succeeds, using `result`.
 */
export async function casUpdate<T, R>(
  redis: Redis,
  key: string,
  fn: (current: T | null) => UpdateStep<T, R>,
  maxAttempts = 20,
): Promise<R> {
  for (let i = 0; i < maxAttempts; i++) {
    const cur = await casGet<T>(redis, key)
    const step = fn(cur?.doc ?? null)
    if ('skip' in step) return step.result
    if (await casSet(redis, key, cur?.version ?? 0, step.write, step.ttlMs ?? 0)) return step.result
  }
  throw new Error(`casUpdate: too many conflicts on ${key}`)
}
