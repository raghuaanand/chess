import { remainingAt, replay } from '@chess/chess-core'
import { jobs, type FactPayload } from '@chess/protocol'
import { canSeeEval, predict, spectatorDelayPlies, DEFAULT_MODEL } from '@chess/winprob'
import type { Ctx } from '../ctx.js'
import { rooms } from '../keys.js'
import { isOver, type GameRecord } from '../games/types.js'
import { evalContext } from '../games/view.js'

type EvalUpdate = FactPayload<'eval:update'>

const EVALS_TTL_MS = 2 * 3600_000

/** Clocks as they were at position `ply` (after `ply` moves). */
function clocksAt(g: GameRecord, ply: number, now: number): { w: number; b: number } {
  if (ply === g.moves.length) return remainingAt(g.clock, now)
  if (ply === 0) {
    const base = g.timeControl.kind === 'live' ? g.timeControl.baseMs : 0
    return { w: base, b: base }
  }
  const m = g.moves[ply - 1]!
  return { w: m.clockW, b: m.clockB }
}

/** Engine result → win/draw/loss for this game (ratings + clocks), as an `eval:update` payload. */
export function buildEvalUpdate(g: GameRecord, r: jobs.LiveEvalResult, now: number): EvalUpdate {
  const fen =
    r.ply === g.moves.length
      ? g.fen
      : replay(
          g.initialFen,
          g.moves.slice(0, r.ply).map((m) => m.uci),
        ).fen
  const tc = g.timeControl
  const p = predict(
    {
      eval: { cp: r.score.cp, mate: r.score.mate, wdl: r.score.wdl },
      fen,
      ply: r.ply,
      sideToMove: r.sideToMove,
      ratingWhite: g.white.rating,
      ratingBlack: g.black.rating,
      remainingMs: tc.kind === 'live' ? clocksAt(g, r.ply, now) : null,
      ...(tc.kind === 'live' ? { baseMs: tc.baseMs, incrementMs: tc.incrementMs } : {}),
      category: g.category,
    },
    { model: DEFAULT_MODEL },
  )
  return {
    gameId: g.id,
    ply: r.ply,
    cp: r.score.cp,
    ...(r.score.mate !== null ? { mate: r.score.mate } : {}),
    wdl: r.score.wdl,
    depth: r.score.depth,
    features: {
      cp: r.score.cp,
      mate: r.score.mate,
      wdl: r.score.wdl,
      depth: r.score.depth,
      sideToMove: r.sideToMove,
    },
    prob: { w: p.w, d: p.d, l: p.b },
    modelVersion: p.modelVersion,
  }
}

/** Handle one message from apps/analysis on CHANNELS.liveEvalResult. Exactly one instance handles each. */
export async function onLiveEvalResult(ctx: Ctx, raw: string): Promise<void> {
  let r: jobs.LiveEvalResult
  try {
    r = jobs.LiveEvalResult.parse(JSON.parse(raw))
  } catch {
    ctx.log('warn', 'bad live-eval result message')
    return
  }
  const first = await ctx.redis.set(ctx.keys.evalEmitted(r.gameId, r.ply), '1', 'PX', 60_000, 'NX')
  if (first !== 'OK') return
  const g = await ctx.games.get(r.gameId)
  if (!g || r.ply > g.moves.length) return
  const update = buildEvalUpdate(g, r, ctx.cfg.now())
  await ctx.redis
    .multi()
    .hset(ctx.keys.gameEvals(g.id), String(r.ply), JSON.stringify(update))
    .pexpire(ctx.keys.gameEvals(g.id), EVALS_TTL_MS)
    .exec()

  const gc = evalContext(g)
  // Players: only if allowed (never in a rated game in progress — rule 6).
  if (canSeeEval({ role: 'player' }, gc)) ctx.io.to(rooms.evalPlayers(g.id)).emit('eval:update', update)
  // Spectators: with the delay (1 ply for rated games in progress).
  const delay = spectatorDelayPlies(gc)
  if (r.ply <= g.moves.length - delay) ctx.io.to(rooms.evalSpectators(g.id)).emit('eval:update', update)
}

/** After a move, send spectators the eval that the delay was holding back (if it already arrived). */
export async function emitDelayedSpectatorEval(ctx: Ctx, g: GameRecord): Promise<void> {
  const delay = isOver(g) ? 0 : spectatorDelayPlies(evalContext(g))
  if (delay === 0) return
  const ply = g.moves.length - delay
  if (ply < 0) return
  const raw = await ctx.redis.hget(ctx.keys.gameEvals(g.id), String(ply))
  if (raw) ctx.io.to(rooms.evalSpectators(g.id)).emit('eval:update', JSON.parse(raw) as EvalUpdate)
}
