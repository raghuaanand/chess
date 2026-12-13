import 'server-only'
import { Redis } from 'ioredis'
import { env } from '../env'

let client: Redis | undefined

export function redis(): Redis {
  client ??= new Redis(env.redisUrl, { maxRetriesPerRequest: 2, lazyConnect: false })
  return client
}

/** Fixed-window rate limit. Returns true when the call is allowed. Fails open if Redis is down. */
export async function rateLimit(key: string, max: number, windowSec: number): Promise<boolean> {
  try {
    const k = `ratelimit:${key}`
    const n = await redis().incr(k)
    if (n === 1) await redis().expire(k, windowSec)
    return n <= max
  } catch {
    return true
  }
}
