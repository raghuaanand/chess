import { canAbort, endOnAbandon, endOnAbort, endOnAgreement, endOnResign, type Colour, type GameEnd } from '@chess/chess-core'
import { canSeeEval } from '@chess/winprob'
import { on, reject } from '../command.js'
import type { AppSocket, Ctx } from '../ctx.js'
import { rooms } from '../keys.js'
import type { RateLimiter } from '../rate-limit.js'
import { createGame, newGameId } from './create.js'
import { endGame } from './finish.js'
import { applyMoveCommand, canOfferDraw } from './rules.js'
import { colourOf, isOver, playerOf, type GameRecord } from './types.js'
import { claimableAt, clockFields, evalContext, toGameState } from './view.js'
import { enqueueLiveEval } from '../evals/producer.js'

const opp = (c: Colour): Colour => (c === 'w' ? 'b' : 'w')

async function load(ctx: Ctx, gameId: string): Promise<GameRecord> {
  const g = await ctx.games.get(gameId)
  if (!g) reject('GAME_NOT_FOUND')
  return g!
}

function me(g: GameRecord, socket: AppSocket): Colour {
  const c = colourOf(g, socket.data.userId)
  if (!c) reject('NOT_A_PLAYER')
  return c!
}

/** End by a player's action; answers GAME_OVER if it was already over. */
async function endBy(ctx: Ctx, gameId: string, decide: (g: GameRecord) => GameEnd | null) {
  const ok = await endGame(ctx, gameId, decide)
  if (!ok) {
    const g = await ctx.games.get(gameId)
    if (!g || isOver(g)) reject('GAME_OVER')
  }
}

export function registerGameHandlers(ctx: Ctx, socket: AppSocket, limiter: RateLimiter) {
  const userId = socket.data.userId

  on(ctx, socket, limiter, 'game:join', async ({ gameId }) => {
    const g = await load(ctx, gameId)
    await socket.join(rooms.game(gameId))
    const c = colourOf(g, userId)
    if (c && g.disconnectedAt[c] !== null && !isOver(g)) await markConnected(ctx, gameId, c)
    const fresh = (await ctx.games.get(gameId)) ?? g
    return { ok: true, state: toGameState(fresh, userId, ctx.cfg.now(), ctx.cfg.claimAfterMs) }
  })

  on(ctx, socket, limiter, 'game:move', async (cmd) => {
    const now = ctx.cfg.now()
    type R = Awaited<ReturnType<typeof applyMoveCommand>>
    const outcome = await ctx.games.update<R>(cmd.gameId, (g) => {
      if (!g) return { skip: true, result: { kind: 'error', code: 'GAME_NOT_FOUND' } }
      const o = applyMoveCommand(g, { ...cmd, userId }, now, ctx.cfg.clock)
      if (o.kind === 'ok' || o.kind === 'timeout') return { write: o.game, result: o }
      return { skip: true, result: o }
    })
    if (outcome.kind === 'duplicate') return { ok: true }
    if (outcome.kind === 'error') return reject(outcome.code)
    if (outcome.kind === 'timeout') {
      await ctx.hooks.gameEnded(cmd.gameId)
      return reject('GAME_OVER')
    }
    const g = outcome.game
    const moved = {
      gameId: g.id,
      ply: outcome.ply,
      san: outcome.move.san,
      uci: outcome.move.uci,
      fen: g.fen,
      moveId: cmd.moveId,
      ...clockFields(g, now),
      ...(g.clock.firstMoveDeadlineAt !== null && !isOver(g) ? { firstMoveDeadline: g.clock.firstMoveDeadlineAt } : {}),
    }
    ctx.io.to(rooms.game(g.id)).emit('game:moved', moved)
    if (outcome.declinedDrawBy) {
      ctx.io.to(rooms.game(g.id)).emit('game:draw:declined', { gameId: g.id, ply: g.moves.length, by: outcome.declinedDrawBy })
    }
    if (outcome.end) await ctx.hooks.gameEnded(g.id)
    else {
      ctx.hooks.gameTouched(g.id)
      void enqueueLiveEval(ctx, g)
    }
    return { ok: true }
  })

  on(ctx, socket, limiter, 'game:abort', async ({ gameId }) => {
    const g = await load(ctx, gameId)
    me(g, socket)
    if (isOver(g)) reject('GAME_OVER')
    if (g.status !== 'created' || !canAbort(g.moves.length)) reject('CANNOT_ABORT')
    await endBy(ctx, gameId, (cur) => (cur.status === 'created' && canAbort(cur.moves.length) ? endOnAbort() : null))
    return { ok: true }
  })

  on(ctx, socket, limiter, 'game:resign', async ({ gameId }) => {
    const g = await load(ctx, gameId)
    const c = me(g, socket)
    // Before both first moves, resigning just aborts (no result, no rating change).
    await endBy(ctx, gameId, (cur) => (cur.status === 'created' ? endOnAbort() : endOnResign(c)))
    return { ok: true }
  })

  on(ctx, socket, limiter, 'game:draw:offer', async ({ gameId }) => {
    const g0 = await load(ctx, gameId)
    const c = me(g0, socket)
    // An offer while the opponent's offer is pending is an acceptance.
    if (g0.drawOffer && g0.drawOffer.by !== c) {
      await endBy(ctx, gameId, (cur) => (cur.drawOffer && cur.drawOffer.by !== c ? endOnAgreement() : null))
      return { ok: true }
    }
    const res = await ctx.games.update<{ error: string | null; ply: number }>(gameId, (g) => {
      if (!g) return { skip: true, result: { error: 'GAME_NOT_FOUND', ply: 0 } }
      if (isOver(g)) return { skip: true, result: { error: 'GAME_OVER', ply: 0 } }
      const err = canOfferDraw(g, c, ctx.cfg.maxDrawOffers)
      if (err) return { skip: true, result: { error: err, ply: 0 } }
      const ply = g.moves.length
      return {
        write: {
          ...g,
          drawOffer: { by: c, ply },
          drawOffers: { ...g.drawOffers, [c]: g.drawOffers[c] + 1 },
          lastDrawOfferPly: { ...g.lastDrawOfferPly, [c]: ply },
        },
        result: { error: null, ply },
      }
    })
    if (res.error) reject(res.error as never)
    ctx.io.to(rooms.game(gameId)).emit('game:draw:offered', { gameId, ply: res.ply, by: c })
    return { ok: true }
  })

  on(ctx, socket, limiter, 'game:draw:accept', async ({ gameId }) => {
    const g = await load(ctx, gameId)
    const c = me(g, socket)
    if (isOver(g)) reject('GAME_OVER')
    if (!g.drawOffer || g.drawOffer.by === c) reject('NO_DRAW_OFFER')
    await endBy(ctx, gameId, (cur) => (cur.drawOffer && cur.drawOffer.by !== c ? endOnAgreement() : null))
    return { ok: true }
  })

  on(ctx, socket, limiter, 'game:draw:decline', async ({ gameId }) => {
    const g0 = await load(ctx, gameId)
    const c = me(g0, socket)
    const res = await ctx.games.update<{ ok: boolean; ply: number }>(gameId, (g) => {
      if (!g || isOver(g) || !g.drawOffer || g.drawOffer.by === c) return { skip: true, result: { ok: false, ply: 0 } }
      return { write: { ...g, drawOffer: null }, result: { ok: true, ply: g.moves.length } }
    })
    if (!res.ok) reject('NO_DRAW_OFFER')
    ctx.io.to(rooms.game(gameId)).emit('game:draw:declined', { gameId, ply: res.ply, by: c })
    return { ok: true }
  })

  const claim = (kind: 'win' | 'draw') => async ({ gameId }: { gameId: string }) => {
    const g = await load(ctx, gameId)
    const c = me(g, socket)
    if (isOver(g)) reject('GAME_OVER')
    const now = ctx.cfg.now()
    const can = (cur: GameRecord) => {
      if (cur.status !== 'started') return false
      const at = claimableAt(cur, opp(c), ctx.cfg.claimAfterMs)
      return at !== null && now >= at
    }
    if (!can(g)) reject('CANNOT_CLAIM')
    await endBy(ctx, gameId, (cur) => {
      if (!can(cur)) return null
      return kind === 'win' ? endOnAbandon(cur.fen, opp(c)) : { result: '1/2-1/2', termination: 'abandoned', winner: null }
    })
    return { ok: true as const }
  }
  on(ctx, socket, limiter, 'game:claim-win', claim('win'))
  on(ctx, socket, limiter, 'game:claim-draw', claim('draw'))

  on(ctx, socket, limiter, 'game:rematch:offer', async ({ gameId }) => {
    const g0 = await load(ctx, gameId)
    const c = me(g0, socket)
    const now = ctx.cfg.now()
    if (g0.rematch && g0.rematch.by !== c && g0.rematch.expiresAt > now && !g0.rematch.gameId) {
      await acceptRematch(ctx, gameId, c)
      return { ok: true }
    }
    const res = await ctx.games.update<boolean>(gameId, (g) => {
      if (!g || g.status !== 'ended' || g.rematch?.gameId) return { skip: true, result: false }
      return { write: { ...g, rematch: { by: c, expiresAt: now + ctx.cfg.rematchWindowMs } }, result: true }
    })
    if (!res) reject('REMATCH_UNAVAILABLE')
    emitToPlayers(ctx, g0, 'game:rematch:offered', { gameId, ply: g0.moves.length, by: c })
    return { ok: true }
  })

  on(ctx, socket, limiter, 'game:rematch:accept', async ({ gameId }) => {
    const g = await load(ctx, gameId)
    const c = me(g, socket)
    return { ok: true, gameId: await acceptRematch(ctx, gameId, c) }
  })

  on(ctx, socket, limiter, 'game:rematch:decline', async ({ gameId }) => {
    const g0 = await load(ctx, gameId)
    const c = me(g0, socket)
    const res = await ctx.games.update<boolean>(gameId, (g) => {
      if (!g || !g.rematch || g.rematch.by === c || g.rematch.gameId) return { skip: true, result: false }
      return { write: { ...g, rematch: null }, result: true }
    })
    if (!res) reject('REMATCH_UNAVAILABLE')
    emitToPlayers(ctx, g0, 'game:rematch:declined', { gameId, ply: g0.moves.length, by: c })
    return { ok: true }
  })

  on(ctx, socket, limiter, 'eval:subscribe', async ({ gameId }) => {
    const g = await load(ctx, gameId)
    const role = colourOf(g, userId) ? 'player' : 'spectator'
    if (!canSeeEval({ role }, evalContext(g))) reject('EVAL_NOT_VISIBLE')
    await socket.join(role === 'player' ? rooms.evalPlayers(gameId) : rooms.evalSpectators(gameId))
    return { ok: true }
  })

  on(ctx, socket, limiter, 'eval:unsubscribe', async ({ gameId }) => {
    await socket.leave(rooms.evalPlayers(gameId))
    await socket.leave(rooms.evalSpectators(gameId))
    return { ok: true }
  })
}

function emitToPlayers(
  ctx: Ctx,
  g: GameRecord,
  event: 'game:rematch:offered' | 'game:rematch:declined',
  payload: { gameId: string; ply: number; by: Colour },
) {
  ctx.io.to([rooms.game(g.id), rooms.user(g.white.userId), rooms.user(g.black.userId)]).emit(event, payload)
}

/** Accept a rematch exactly once: colours swapped, same time control and rated setting (spec 04). */
async function acceptRematch(ctx: Ctx, gameId: string, c: Colour): Promise<string> {
  const now = ctx.cfg.now()
  const newId = newGameId()
  const res = await ctx.games.update<{ id: string | null; create: boolean; g: GameRecord | null }>(gameId, (g) => {
    if (!g?.rematch || g.rematch.by === c) return { skip: true, result: { id: null, create: false, g: null } }
    if (g.rematch.gameId) return { skip: true, result: { id: g.rematch.gameId, create: false, g } }
    if (g.rematch.expiresAt <= now) return { skip: true, result: { id: null, create: false, g: null } }
    return { write: { ...g, rematch: { ...g.rematch, gameId: newId } }, result: { id: newId, create: true, g } }
  })
  if (!res.id || !res.g) return reject('REMATCH_UNAVAILABLE')
  if (res.create) {
    const old = res.g
    await createGame(ctx, { whiteId: playerOf(old, 'b').userId, blackId: playerOf(old, 'w').userId, timeControl: old.timeControl, rated: old.rated, evalOptIn: old.evalOptIn }, newId)
  }
  return res.id
}

/** A player is back: clear the disconnect mark and tell the opponent. */
export async function markConnected(ctx: Ctx, gameId: string, c: Colour): Promise<void> {
  const changed = await ctx.games.update<GameRecord | null>(gameId, (g) => {
    if (!g || isOver(g) || g.disconnectedAt[c] === null) return { skip: true, result: null }
    const next = { ...g, disconnectedAt: { ...g.disconnectedAt, [c]: null } }
    return { write: next, result: next }
  })
  if (changed) {
    ctx.io.to(rooms.user(playerOf(changed, opp(c)).userId)).emit('game:opponent:connection', {
      gameId, ply: changed.moves.length, connected: true,
    })
  }
}

/** A player has had no socket for the grace period: mark and tell the opponent when they can claim. */
export async function markDisconnected(ctx: Ctx, gameId: string, c: Colour, since: number): Promise<void> {
  const changed = await ctx.games.update<GameRecord | null>(gameId, (g) => {
    if (!g || isOver(g) || g.disconnectedAt[c] !== null) return { skip: true, result: null }
    const next = { ...g, disconnectedAt: { ...g.disconnectedAt, [c]: since } }
    return { write: next, result: next }
  })
  if (changed) {
    const at = claimableAt(changed, c, ctx.cfg.claimAfterMs)
    ctx.io.to(rooms.user(playerOf(changed, opp(c)).userId)).emit('game:opponent:connection', {
      gameId, ply: changed.moves.length, connected: false, ...(at !== null && changed.status === 'started' ? { claimableAt: at } : {}),
    })
  }
}
