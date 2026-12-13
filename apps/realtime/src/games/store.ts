import type { Redis } from 'ioredis'
import { casGet, casUpdate, type UpdateStep } from '../cas.js'
import type { Keys } from '../keys.js'
import type { GameRecord } from './types.js'

export class GameStore {
  constructor(
    private readonly redis: Redis,
    private readonly keys: Keys,
    private readonly endedTtlMs: number,
  ) {}

  async get(id: string): Promise<GameRecord | null> {
    return (await casGet<GameRecord>(this.redis, this.keys.game(id)))?.doc ?? null
  }

  /**
   * Atomic update. `fn` returns the new record (or skip). Finished games get the ended-TTL automatically.
   */
  update<R>(id: string, fn: (g: GameRecord | null) => UpdateStep<GameRecord, R>): Promise<R> {
    return casUpdate<GameRecord, R>(this.redis, this.keys.game(id), (cur) => {
      const step = fn(cur)
      if ('write' in step && step.ttlMs === undefined) {
        const over = step.write.status === 'ended' || step.write.status === 'aborted'
        return { ...step, ttlMs: over && step.write.persisted ? this.endedTtlMs : 0 }
      }
      return step
    })
  }
}
