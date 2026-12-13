import { z } from 'zod'
import { Colour, Fen, GameId, PracticeId, Uci, WdlPermille } from '../common.js'
import { Ply } from '../game.js'

export const QUEUE_NAMES = { liveEval: 'live-eval', review: 'review', practiceMove: 'practice-move' } as const

/**
 * Redis pub/sub channels from apps/analysis back to apps/realtime.
 * - liveEvalResult: JSON LiveEvalResult for every finished live-eval job (realtime applies winprob + canSeeEval).
 * - reviewReady: JSON ReviewReady when a review row is saved (realtime emits `review:ready` to both players).
 * practice-move results are not published: realtime awaits the BullMQ job (QueueEvents + waitUntilFinished).
 */
export const CHANNELS = { liveEvalResult: 'analysis:live-eval-result', reviewReady: 'analysis:review-ready' } as const

/** BullMQ job ids (no ":" allowed by BullMQ), so repeated requests are deduplicated. */
export const jobIds = {
  liveEval: (gameId: string, ply: number) => `live-eval_${gameId}_${ply}`,
  review: (gameId: string) => `review_${gameId}`,
  practiceMove: (practiceId: string, ply: number) => `practice-move_${practiceId}_${ply}`,
}

// live-eval: one position of a live game, short budget
export const LiveEvalJob = z.object({
  gameId: GameId,
  ply: Ply,
  initialFen: Fen,
  moves: z.array(Uci),
  fen: Fen,
  /** Drop the job if it starts after this server time (ms). */
  deadline: z.int(),
  movetimeMs: z.int().positive().max(5000).default(150),
})
export const EngineScore = z.object({
  /** White's point of view, clamped ±1000. */
  cp: z.int().min(-1000).max(1000),
  mate: z.int().nullable(),
  wdl: WdlPermille,
  depth: z.int().nonnegative(),
  bestUci: Uci.nullable(),
})
export const LiveEvalResult = z.object({ gameId: GameId, ply: Ply, sideToMove: Colour, score: EngineScore })

// review: whole game, deeper, MultiPV 3 (spec 06)
export const ReviewJob = z.object({
  gameId: GameId,
  depth: z.int().positive().default(18),
  multipv: z.int().positive().max(5).default(3),
  requestedBy: z.string().optional(),
})

// practice-move: computer move at a level (spec 07)
export const PracticeMoveJob = z.object({
  practiceId: PracticeId,
  ply: Ply,
  initialFen: Fen,
  moves: z.array(Uci),
  level: z.int().min(1).max(10),
  /** Replay mode after deviation: play at this Elo (clamped to the engine's range). */
  targetElo: z.int().optional(),
  /** Remaining clock if timed. */
  remainingMs: z.int().optional(),
  /** Used for the "random legal move" part of level 1, so results are reproducible. */
  seed: z.int(),
})
export const PracticeMoveResult = z.object({ practiceId: PracticeId, ply: Ply, uci: Uci })

export const ReviewReady = z.object({ gameId: GameId })
export type ReviewReady = z.infer<typeof ReviewReady>

export type LiveEvalJob = z.infer<typeof LiveEvalJob>
export type EngineScore = z.infer<typeof EngineScore>
export type LiveEvalResult = z.infer<typeof LiveEvalResult>
export type ReviewJob = z.infer<typeof ReviewJob>
export type PracticeMoveJob = z.infer<typeof PracticeMoveJob>
export type PracticeMoveResult = z.infer<typeof PracticeMoveResult>
