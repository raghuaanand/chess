import { checkTimeout, endOnAbort, endOnTimeout, nextDeadline } from '@chess/chess-core'
import type { Ctx } from '../ctx.js'
import { endGame } from './finish.js'
import { isOver } from './types.js'

const REFRESH_LUA = `
if redis.call('GET', KEYS[1]) == ARGV[1] then return redis.call('PEXPIRE', KEYS[1], ARGV[2]) end
return 0`
const RELEASE_LUA = `
if redis.call('GET', KEYS[1]) == ARGV[1] then return redis.call('DEL', KEYS[1]) end
return 0`

const MAX_TIMER_MS = 3600_000

/**
 * Game ownership and flag timers (architecture "Clock model", CLAUDE.md "owner instance").
 * Any instance may write a game (all writes are compare-and-set), but exactly one owner runs its timers.
 * Owners hold `game-owner:<id>` with a TTL; the sweeper refreshes it and adopts games whose owner died.
 */
export class GameTimers {
  private timers = new Map<string, NodeJS.Timeout | null>()
  private interval: NodeJS.Timeout | null = null

  constructor(private readonly ctx: Ctx) {}

  start(): void {
    if (this.ctx.cfg.autoTimers) this.interval = setInterval(() => void this.sweep(), this.ctx.cfg.sweepIntervalMs)
  }

  async close(): Promise<void> {
    if (this.interval) clearInterval(this.interval)
    for (const [id, t] of this.timers) {
      if (t) clearTimeout(t)
      await this.ctx.redis.eval(RELEASE_LUA, 1, this.ctx.keys.gameOwner(id), this.ctx.cfg.instanceId)
    }
    this.timers.clear()
  }

  private async acquire(id: string): Promise<boolean> {
    if (this.timers.has(id)) {
      const r = await this.ctx.redis.eval(REFRESH_LUA, 1, this.ctx.keys.gameOwner(id), this.ctx.cfg.instanceId, String(this.ctx.cfg.ownerLockMs))
      if (r === 1) return true
      this.drop(id)
    }
    const ok = await this.ctx.redis.set(this.ctx.keys.gameOwner(id), this.ctx.cfg.instanceId, 'PX', this.ctx.cfg.ownerLockMs, 'NX')
    if (ok === 'OK') this.timers.set(id, null)
    return ok === 'OK'
  }

  private drop(id: string) {
    const t = this.timers.get(id)
    if (t) clearTimeout(t)
    this.timers.delete(id)
  }

  /** A game changed on this instance. */
  async touch(id: string): Promise<void> {
    if (await this.acquire(id)) await this.schedule(id)
    else await this.ctx.redis.publish(this.ctx.keys.touchedChannel, id)
  }

  /** Another instance changed a game. */
  async onTouched(id: string): Promise<void> {
    if (this.timers.has(id) || (await this.acquire(id))) await this.schedule(id)
  }

  private async schedule(id: string): Promise<void> {
    const g = await this.ctx.games.get(id)
    const old = this.timers.get(id)
    if (old) clearTimeout(old)
    if (!g || isOver(g)) {
      this.timers.delete(id)
      await this.ctx.redis.eval(RELEASE_LUA, 1, this.ctx.keys.gameOwner(id), this.ctx.cfg.instanceId)
      return
    }
    const d = nextDeadline(g.clock, this.ctx.cfg.clock)
    if (!d || !this.ctx.cfg.autoTimers) {
      this.timers.set(id, null)
      return
    }
    const delay = Math.min(MAX_TIMER_MS, Math.max(0, d.atMs - this.ctx.cfg.now()))
    this.timers.set(
      id,
      setTimeout(() => {
        void this.runDeadline(id).then(() => this.schedule(id)).catch((e: unknown) => this.ctx.log('error', 'timer', e))
      }, delay),
    )
  }

  /** End the game if a flag or first-move deadline has passed. */
  async runDeadline(id: string): Promise<boolean> {
    const now = this.ctx.cfg.now()
    return endGame(this.ctx, id, (g) => {
      const t = checkTimeout(g.clock, now, this.ctx.cfg.clock)
      if (!t) return null
      return t.kind === 'flag' ? endOnTimeout(g.fen, t.side) : endOnAbort()
    })
  }

  /** Background pass: keep locks, adopt orphaned games, backstop timers. */
  async sweep(): Promise<void> {
    try {
      const ids = await this.ctx.redis.smembers(this.ctx.keys.activeGames)
      for (const id of ids) {
        if (await this.acquire(id)) {
          if (this.timers.get(id) === null || !this.timers.has(id)) await this.schedule(id)
          await this.runDeadline(id)
        }
      }
    } catch (err) {
      this.ctx.log('error', 'sweep failed', err)
    }
  }

  /** Tests: check every active game's deadlines now, whoever owns it. */
  async runAllDeadlines(): Promise<void> {
    for (const id of await this.ctx.redis.smembers(this.ctx.keys.activeGames)) await this.runDeadline(id)
  }
}
