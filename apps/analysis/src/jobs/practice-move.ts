import { legalMoves, replay } from '@chess/chess-core'
import { jobs } from '@chess/protocol'

const { PracticeMoveJob } = jobs
type PracticeMoveResult = jobs.PracticeMoveResult
import type { EnginePool } from '../engine/pool.js'
import { LEVELS, rng, settingsForElo } from './practice-levels.js'

/** One computer move for the Practice Arena. The result is returned to the waiting realtime server. */
export async function runPracticeMove(data: unknown, deps: { pool: EnginePool }): Promise<PracticeMoveResult> {
  const job = PracticeMoveJob.parse(data)
  const state = replay(job.initialFen, job.moves)
  const legal = legalMoves(state)
  if (legal.length === 0) throw new Error('no legal moves: game is over')
  const settings = job.targetElo !== undefined ? settingsForElo(job.targetElo) : LEVELS[job.level]!
  const rand = rng(job.seed + job.ply)
  if (settings.randomMoveChance > 0 && rand() < settings.randomMoveChance) {
    const uci = legal[Math.floor(rand() * legal.length)]!
    return { practiceId: job.practiceId, ply: job.ply, uci }
  }
  // When timed, never think longer than a small share of the remaining clock.
  let limit = settings.limit
  if (job.remainingMs !== undefined && 'movetime' in limit) {
    limit = { movetime: Math.max(50, Math.min(limit.movetime, Math.floor(job.remainingMs / 30))) }
  }
  const r = await deps.pool.search({
    fen: job.initialFen,
    moves: job.moves,
    limit,
    ...(settings.elo !== undefined ? { elo: settings.elo } : {}),
    ...(settings.skillLevel !== undefined ? { skillLevel: settings.skillLevel } : {}),
  })
  const uci = r.bestmove && legal.includes(r.bestmove) ? r.bestmove : legal[0]!
  return { practiceId: job.practiceId, ply: job.ply, uci }
}
