import { endOnResign, newGame, replay, tryMove, uciToSan, type GameEnd } from '@chess/chess-core'
import { jobs } from '@chess/protocol'
import type { Job } from 'bullmq'
import { casGet, casUpdate } from '../cas.js'
import { on, reject } from '../command.js'
import type { AppSocket, Ctx } from '../ctx.js'
import { bullJobId } from '../bull.js'
import { rooms } from '../keys.js'
import type { RateLimiter } from '../rate-limit.js'
import { PRACTICE_TTL_MS, type PracticeRecord } from './store.js'

const sideToMove = (p: PracticeRecord) => replay(p.initialFen, p.moves).sideToMove

async function load(ctx: Ctx, id: string, userId: string): Promise<PracticeRecord> {
  const p = (await casGet<PracticeRecord>(ctx.redis, ctx.keys.practice(id)))?.doc
  if (!p || p.userId !== userId) reject('PRACTICE_NOT_FOUND')
  return p!
}

type Applied = { ok: true; p: PracticeRecord; san: string; fen: string; ply: number; end: GameEnd | null } | { ok: false; code: string }

/** Pure: apply one move to a practice record (user or computer). */
export function applyPracticeMove(p: PracticeRecord, ply: number, uci: string, byComputer: boolean): Applied {
  if (p.status !== 'active') return { ok: false, code: 'GAME_OVER' }
  if (ply !== p.moves.length) return { ok: false, code: 'STALE_PLY' }
  const state = replay(p.initialFen, p.moves)
  const userTurn = state.sideToMove === p.userColour
  if (userTurn === byComputer) return { ok: false, code: 'NOT_YOUR_TURN' }
  const r = tryMove(state, uci)
  if (!r.ok) return { ok: false, code: r.code === 'PROMOTION_REQUIRED' ? 'PROMOTION_REQUIRED' : 'ILLEGAL_MOVE' }
  let replayInfo = p.replay
  if (replayInfo?.onBook && !byComputer) {
    const real = replayInfo.realMoves[ply]
    if (real !== uci) {
      const realSan = real ? (uciToSan(state.fen, real) ?? real) : '—'
      replayInfo = { ...replayInfo, onBook: false, deviation: { ply, realSan } }
    }
  }
  const next: PracticeRecord = {
    ...p,
    moves: [...p.moves, r.move.uci],
    sans: [...p.sans, r.san],
    ...(replayInfo ? { replay: replayInfo } : {}),
    ...(r.end ? { status: 'ended' as const, result: r.end.result ?? '1/2-1/2', termination: r.end.termination } : {}),
  }
  return { ok: true, p: next, san: r.san, fen: r.state.fen, ply, end: r.end }
}

async function writeMove(ctx: Ctx, id: string, ply: number, uci: string, byComputer: boolean): Promise<Applied> {
  return casUpdate<PracticeRecord, Applied>(ctx.redis, ctx.keys.practice(id), (p) => {
    if (!p) return { skip: true, result: { ok: false, code: 'PRACTICE_NOT_FOUND' } }
    const a = applyPracticeMove(p, ply, uci, byComputer)
    return a.ok ? { write: a.p, result: a, ttlMs: PRACTICE_TTL_MS } : { skip: true, result: a }
  })
}

function emitMoved(ctx: Ctx, a: Extract<Applied, { ok: true }>, uci: string, justDeviated: boolean) {
  const r = a.p.replay
  ctx.io.to(rooms.practice(a.p.id)).emit('practice:moved', {
    practiceId: a.p.id,
    ply: a.ply,
    uci,
    san: a.san,
    fen: a.fen,
    ...(r ? { onBook: r.onBook } : {}),
    ...(justDeviated && r?.deviation ? { deviation: r.deviation } : {}),
  })
}

/** Ask apps/analysis for a move and wait for it (spec 07: practice-move queue). */
async function engineMove(ctx: Ctx, p: PracticeRecord, level: number): Promise<string> {
  const ply = p.moves.length
  const data: jobs.PracticeMoveJob = {
    practiceId: p.id,
    ply,
    initialFen: p.initialFen,
    moves: p.moves,
    level,
    ...(p.replay && !p.replay.onBook && p.replay.targetElo ? { targetElo: p.replay.targetElo } : {}),
    seed: p.seed + ply,
  }
  const job = await ctx.queues.practiceMove.add(jobs.QUEUE_NAMES.practiceMove, data, {
    jobId: bullJobId(`${jobs.jobIds.practiceMove(p.id, ply)}:${level}:${Date.now()}`),
    priority: 1,
    removeOnComplete: true,
    removeOnFail: true,
  })
  const result = jobs.PracticeMoveResult.parse(await (job as Job).waitUntilFinished(ctx.queues.practiceEvents, ctx.cfg.practiceMoveTimeoutMs))
  return result.uci
}

/** The computer's turn: play the real move while on book (replay mode), else ask the engine. */
export async function computerTurn(ctx: Ctx, id: string): Promise<void> {
  const p = (await casGet<PracticeRecord>(ctx.redis, ctx.keys.practice(id)))?.doc
  if (!p || p.status !== 'active' || sideToMove(p) === p.userColour) return
  const ply = p.moves.length
  const real = p.replay?.onBook ? p.replay.realMoves[ply] : undefined
  let uci = real
  if (!uci) {
    try {
      uci = await engineMove(ctx, p, p.level)
    } catch (err) {
      ctx.log('warn', `practice ${id}: engine move failed`, err)
      return
    }
  }
  const a = await writeMove(ctx, id, ply, uci, true)
  if (!a.ok) return
  emitMoved(ctx, a, uci, false)
  if (a.end) await finishPractice(ctx, a.p)
}

/** Save a finished practice game (unrated, source=practice) and queue its review. */
export async function finishPractice(ctx: Ctx, p: PracticeRecord): Promise<void> {
  const result = p.result ?? '1/2-1/2'
  const termination = p.termination ?? 'agreement'
  try {
    const exists = await ctx.db.game.findUnique({ where: { id: p.id }, select: { id: true } })
    if (!exists) {
      let pos = newGame(p.initialFen)
      const moves = p.moves.map((uci, ply) => {
        const r = tryMove(pos, uci)
        if (!r.ok) throw new Error(`practice ${p.id}: illegal stored move`)
        pos = r.state
        return { gameId: p.id, ply, san: r.san, uci, fenAfter: r.state.fen }
      })
      await ctx.db.$transaction([
        ctx.db.game.create({
          data: {
            id: p.id,
            whiteId: p.userColour === 'w' ? p.userId : null,
            blackId: p.userColour === 'b' ? p.userId : null,
            rated: false,
            status: 'ended',
            result,
            termination,
            initialFen: p.initialFen,
            startedAt: new Date(p.createdAt),
            endedAt: new Date(ctx.cfg.now()),
            source: 'practice',
            computerLevel: p.level,
            libraryGameId: p.replay?.libraryGameId ?? null,
          },
        }),
        ctx.db.move.createMany({ data: moves }),
      ])
      if (p.moves.length >= 2) {
        await ctx.queues.review.add('review', { gameId: p.id, depth: 18, multipv: 3 }, { jobId: bullJobId(jobs.jobIds.review(p.id)), removeOnComplete: 1000 })
      }
    }
  } catch (err) {
    ctx.log('error', `practice ${p.id}: save failed`, err)
  }
  ctx.io.to(rooms.practice(p.id)).emit('practice:end', { practiceId: p.id, result, termination, gameId: p.id })
}

export function registerPracticeHandlers(ctx: Ctx, socket: AppSocket, limiter: RateLimiter) {
  const userId = socket.data.userId

  on(ctx, socket, limiter, 'practice:join', async ({ practiceId }) => {
    const p = await load(ctx, practiceId, userId)
    await socket.join(rooms.practice(practiceId))
    const state = replay(p.initialFen, p.moves)
    if (p.status === 'active' && state.sideToMove !== p.userColour) void computerTurn(ctx, practiceId)
    return {
      ok: true,
      practiceId,
      initialFen: p.initialFen,
      moves: p.moves,
      sans: p.sans,
      fen: state.fen,
      ply: p.moves.length,
      level: p.level,
      colour: p.userColour,
      mode: p.mode,
      status: p.status,
      ...(p.result ? { result: p.result } : {}),
      ...(p.termination ? { termination: p.termination } : {}),
      ...(p.replay ? { onBook: p.replay.onBook } : {}),
      ...(p.replay?.deviation ? { deviation: p.replay.deviation } : {}),
      ...(p.replay?.libraryGameId ? { libraryGameId: p.replay.libraryGameId } : {}),
    }
  })

  on(ctx, socket, limiter, 'practice:move', async ({ practiceId, ply, uci }) => {
    const before = await load(ctx, practiceId, userId)
    const a = await writeMove(ctx, practiceId, ply, uci, false)
    if (!a.ok) return reject(a.code as never)
    const justDeviated = !!before.replay?.onBook && !a.p.replay?.onBook
    emitMoved(ctx, a, uci, justDeviated)
    if (a.end) await finishPractice(ctx, a.p)
    else void computerTurn(ctx, practiceId)
    return { ok: true }
  })

  on(ctx, socket, limiter, 'practice:takeback', async ({ practiceId }) => {
    await load(ctx, practiceId, userId)
    const res = await casUpdate<PracticeRecord, { ply: number; fen: string } | null>(ctx.redis, ctx.keys.practice(practiceId), (p) => {
      if (!p || p.status !== 'active' || sideToMove(p) !== p.userColour || p.moves.length < 2) return { skip: true, result: null }
      const moves = p.moves.slice(0, -2)
      const next: PracticeRecord = { ...p, moves, sans: p.sans.slice(0, -2) }
      return { write: next, result: { ply: moves.length, fen: replay(p.initialFen, moves).fen }, ttlMs: PRACTICE_TTL_MS }
    })
    if (!res) reject('NOT_ALLOWED')
    return { ok: true, ...res! }
  })

  on(ctx, socket, limiter, 'practice:hint', async ({ practiceId }) => {
    const p = await load(ctx, practiceId, userId)
    if (p.status !== 'active' || sideToMove(p) !== p.userColour) reject('NOT_YOUR_TURN')
    try {
      return { ok: true, uci: await engineMove(ctx, p, 10) }
    } catch {
      return reject('ENGINE_UNAVAILABLE')
    }
  })

  on(ctx, socket, limiter, 'practice:resign', async ({ practiceId }) => {
    await load(ctx, practiceId, userId)
    const ended = await casUpdate<PracticeRecord, PracticeRecord | null>(ctx.redis, ctx.keys.practice(practiceId), (p) => {
      if (!p || p.status !== 'active') return { skip: true, result: null }
      const end = endOnResign(p.userColour)
      const next: PracticeRecord = { ...p, status: 'ended', result: end.result!, termination: end.termination }
      return { write: next, result: next, ttlMs: PRACTICE_TTL_MS }
    })
    if (!ended) reject('GAME_OVER')
    await finishPractice(ctx, ended!)
    return { ok: true }
  })
}
