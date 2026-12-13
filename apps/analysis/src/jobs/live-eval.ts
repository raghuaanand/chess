import { jobs } from '@chess/protocol'

const { CHANNELS, LiveEvalJob } = jobs
type LiveEvalResult = jobs.LiveEvalResult
import type { Redis } from 'ioredis'
import type { EnginePool } from '../engine/pool.js'
import { analysePosition, clampCp } from '../engine/analyse.js'

export type LiveEvalDeps = { pool: EnginePool; pub: Redis; now?: () => number }

/** Short-budget eval of one live position. Stale jobs (past their deadline) are dropped. */
export async function runLiveEval(data: unknown, deps: LiveEvalDeps): Promise<LiveEvalResult | null> {
  const job = LiveEvalJob.parse(data)
  const now = deps.now ?? Date.now
  if (now() > job.deadline) return null
  const sideToMove = job.fen.split(' ')[1] === 'b' ? 'b' : 'w'
  const r = await deps.pool.with((e) => analysePosition(e, job.fen, sideToMove, { movetime: job.movetimeMs }, 1))
  const top = r.lines[0]
  if (!top) return null
  const wdl = top.wdl ?? [0, 1000, 0]
  const result: LiveEvalResult = {
    gameId: job.gameId,
    ply: job.ply,
    sideToMove,
    score: {
      cp: clampCp(top, sideToMove),
      mate: top.mate ?? null,
      wdl: { w: wdl[0], d: wdl[1], l: wdl[2] }, // White POV: white win, draw, white loss
      depth: top.depth,
      bestUci: r.bestmove,
    },
  }
  await deps.pub.publish(CHANNELS.liveEvalResult, JSON.stringify(result))
  return result
}
