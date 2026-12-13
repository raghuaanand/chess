import { STARTING_FEN, applyUci, gameEnd, newGame, type GameState } from '@chess/chess-core'
import type { Prisma, PrismaClient } from '@chess/db'
import { jobs } from '@chess/protocol'
import { buildReview, type PositionAnalysis, type Review } from '@chess/review'
import type { Redis } from 'ioredis'
import type { EnginePool } from '../engine/pool.js'
import { analysePosition } from '../engine/analyse.js'
import { countBookPlies, epd } from './book.js'

export type ReviewDeps = { pool: EnginePool; pub: Redis; db: PrismaClient }

/** Every position of a game (before each move, plus the final one), built incrementally. */
export function statesOf(initialFen: string, moves: string[]): GameState[] {
  let state = newGame(initialFen)
  const out = [state]
  for (const [i, uci] of moves.entries()) {
    const r = applyUci(state, uci)
    if (!r.ok) throw new Error(`illegal stored move ${uci} at ply ${i}: ${r.code}`)
    state = r.state
    out.push(state)
  }
  return out
}

/** Analyse every position of a game with one engine (MultiPV, fixed depth), then build the review. */
export async function analyseGame(
  pool: EnginePool,
  initialFen: string,
  moves: string[],
  opts: { depth: number; multipv: number; bookPlies: number; result?: '1-0' | '0-1' | '1/2-1/2' | '*' },
): Promise<Review> {
  const states = statesOf(initialFen, moves)
  const analyses: PositionAnalysis[] = await pool.with(async (engine) => {
    await engine.newGame()
    const out: PositionAnalysis[] = []
    for (const p of states) {
      const end = gameEnd(p)
      if (end && (end.termination === 'checkmate' || end.termination === 'stalemate' || end.termination === 'insufficient')) {
        out.push({ lines: [], terminal: end.termination === 'checkmate' ? 'checkmate' : 'draw' })
        continue
      }
      const r = await analysePosition(engine, p.fen, p.sideToMove, { depth: opts.depth }, opts.multipv)
      out.push({ lines: r.lines.map(({ uci, pv, cp, mate }) => ({ uci, pv, cp, mate })) })
    }
    return out
  })
  return buildReview({
    initialFen,
    moves,
    positions: analyses,
    bookPlies: opts.bookPlies,
    startedFromCustomFen: initialFen !== STARTING_FEN,
    ...(opts.result ? { result: opts.result } : {}),
  })
}

export async function runReview(data: unknown, deps: ReviewDeps): Promise<{ gameId: string; cached: boolean }> {
  const job = jobs.ReviewJob.parse(data)
  const engineVersion = deps.pool.engineName
  const existing = await deps.db.review.findUnique({
    where: { gameId_engineVersion_depth: { gameId: job.gameId, engineVersion, depth: job.depth } },
    select: { gameId: true },
  })
  if (!existing) {
    const game = await deps.db.game.findUniqueOrThrow({
      where: { id: job.gameId },
      include: { moves: { orderBy: { ply: 'asc' }, select: { uci: true, fenAfter: true } } },
    })
    const moves = game.moves.map((m) => m.uci)
    const fensAfter = game.moves.map((m) => m.fenAfter)
    const candidates = fensAfter.slice(0, 20).map(epd)
    const known = new Set(
      (await deps.db.opening.findMany({ where: { epd: { in: candidates } }, select: { epd: true } })).map((o) => o.epd),
    )
    const bookPlies = game.initialFen === STARTING_FEN ? countBookPlies(fensAfter, (e) => known.has(e)) : 0
    const result = game.result === '1-0' || game.result === '0-1' || game.result === '1/2-1/2' ? game.result : '*'
    const review = await analyseGame(deps.pool, game.initialFen, moves, {
      depth: job.depth,
      multipv: job.multipv,
      bookPlies,
      result,
    })
    await deps.db.review.upsert({
      where: { gameId_engineVersion_depth: { gameId: job.gameId, engineVersion, depth: job.depth } },
      create: {
        gameId: job.gameId,
        engineVersion,
        depth: job.depth,
        multipv: job.multipv,
        thresholdsVersion: review.thresholdsVersion,
        perMove: review.moves as unknown as Prisma.InputJsonValue,
        accuracyWhite: review.accuracy.w ?? -1,
        accuracyBlack: review.accuracy.b ?? -1,
        keyMoments: review.keyMoments as unknown as Prisma.InputJsonValue,
        summary: { counts: review.counts, graph: review.graph, tooShort: review.tooShort } as unknown as Prisma.InputJsonValue,
      },
      update: {},
    })
  }
  await deps.pub.publish(jobs.CHANNELS.reviewReady, JSON.stringify({ gameId: job.gameId }))
  return { gameId: job.gameId, cached: Boolean(existing) }
}
