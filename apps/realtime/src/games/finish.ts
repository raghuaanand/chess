import { remainingAt, type GameEnd } from '@chess/chess-core'
import { jobs } from '@chess/protocol'
import type { Ctx } from '../ctx.js'
import { rooms } from '../keys.js'
import { bullJobId } from '../bull.js'
import { persistGame } from './persist.js'
import { isOver, type GameRecord } from './types.js'

/**
 * Pure: the record after the game ended. Clocks are frozen at `now` (a flagged side shows 0).
 * Aborted games get status `aborted` and no result.
 */
export function withEnd(g: GameRecord, end: GameEnd, now: number): GameRecord {
  const remaining = remainingAt(g.clock, now)
  if (end.termination === 'timeout' || end.termination === 'timeout_vs_insufficient') remaining[g.sideToMove] = 0
  return {
    ...g,
    status: end.termination === 'aborted' ? 'aborted' : 'ended',
    end,
    endedAt: now,
    clock: { ...g.clock, remainingMs: remaining, turnStartedAt: null, firstMoveDeadlineAt: null },
    drawOffer: null,
  }
}

/**
 * Atomically end a game if `decide` returns an end for the current record. Returns true if this call ended it.
 * Side effects (persist, emits) run through hooks.gameEnded.
 */
export async function endGame(ctx: Ctx, id: string, decide: (g: GameRecord) => GameEnd | null): Promise<boolean> {
  const ended = await ctx.games.update<boolean>(id, (g) => {
    if (!g || isOver(g)) return { skip: true, result: false }
    const end = decide(g)
    if (!end) return { skip: true, result: false }
    return { write: withEnd(g, end, ctx.cfg.now()), result: true }
  })
  if (ended) await ctx.hooks.gameEnded(id)
  return ended
}

const MIN_PLIES_FOR_REVIEW = 2

/**
 * After a game ended in Redis: persist once (lock), mark persisted, queue the review, emit `game:end`,
 * free the player's "in game" state. Idempotent and safe on any instance.
 */
export async function onGameEnded(ctx: Ctx, id: string): Promise<void> {
  const lock = await ctx.redis.set(`${ctx.keys.game(id)}:persist-lock`, ctx.cfg.instanceId, 'PX', 30_000, 'NX')
  if (lock !== 'OK') return
  const g = await ctx.games.get(id)
  if (!g || !isOver(g)) return
  if (g.persisted) return

  let ratingChanges: GameRecord['ratingChanges']
  let persisted = false
  for (let attempt = 0; attempt < 3 && !persisted; attempt++) {
    try {
      ratingChanges = await persistGame(ctx, g)
      persisted = true
    } catch (err) {
      ctx.log('error', `persist game ${id} failed (attempt ${attempt + 1})`, err)
      await new Promise((r) => setTimeout(r, 200 * 2 ** attempt))
    }
  }
  let reviewQueued = false
  if (persisted && g.status === 'ended' && g.moves.length >= MIN_PLIES_FOR_REVIEW) {
    try {
      await ctx.queues.review.add('review', { gameId: id, depth: 18, multipv: 3 }, { jobId: bullJobId(jobs.jobIds.review(id)), removeOnComplete: 1000, removeOnFail: 1000 })
      reviewQueued = true
    } catch (err) {
      ctx.log('warn', `queue review for ${id} failed`, err)
    }
  }
  if (!persisted) await ctx.redis.sadd(ctx.keys.persistPending, id)
  else await ctx.redis.srem(ctx.keys.persistPending, id)

  await ctx.games.update(id, (cur) =>
    cur ? { write: { ...cur, persisted, ...(ratingChanges ? { ratingChanges } : {}), reviewQueued }, result: null } : { skip: true, result: null },
  )
  const multi = ctx.redis
    .multi()
    .srem(ctx.keys.activeGames, id)
    .srem(ctx.keys.userGames(g.white.userId), id)
    .srem(ctx.keys.userGames(g.black.userId), id)
  await multi.exec()
  await ctx.redis.del(`${ctx.keys.game(id)}:persist-lock`)

  const end = g.end!
  ctx.io.to([rooms.game(id), rooms.user(g.white.userId), rooms.user(g.black.userId)]).emit('game:end', {
    gameId: id,
    ply: g.moves.length,
    result: end.result ?? '*',
    termination: end.termination,
    ...(end.winner ? { winner: end.winner } : {}),
    remainingMs: g.clock.remainingMs,
    ...(ratingChanges ? { ratingChanges } : {}),
    reviewQueued,
  })
  ctx.hooks.gameTouched(id)
  await Promise.all([ctx.hooks.presenceChanged(g.white.userId), ctx.hooks.presenceChanged(g.black.userId)])
}

/** Retry games whose Postgres write failed earlier (called by the sweeper). */
export async function retryPendingPersists(ctx: Ctx): Promise<void> {
  for (const id of await ctx.redis.smembers(ctx.keys.persistPending)) {
    const g = await ctx.games.get(id)
    if (!g) {
      await ctx.redis.srem(ctx.keys.persistPending, id)
      continue
    }
    if (!g.persisted) await onGameEnded(ctx, id)
  }
}
