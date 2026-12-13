import { z } from 'zod'
import { GameId, MoveClassification, Uci } from './common.js'
import { Ply } from './game.js'

export const ReviewProgress = z.object({ gameId: GameId, done: z.int().nonnegative(), total: z.int().nonnegative() })
export const ReviewReady = z.object({ gameId: GameId })

/** One engine line, White's point of view (as stored by apps/analysis). */
export const ReviewLine = z.object({
  uci: Uci,
  pv: z.array(Uci),
  cp: z.int().nullable().optional(),
  mate: z.int().nullable().optional(),
})

const Score = z.object({ cp: z.int().nullable().optional(), mate: z.int().nullable().optional() })

/** Mirrors `MoveReview` in packages/review (what the analysis worker stores in Review.perMove). */
export const ReviewMove = z.object({
  ply: Ply,
  colour: z.enum(['w', 'b']),
  uci: Uci,
  san: z.string(),
  fenBefore: z.string(),
  classification: MoveClassification.nullable(),
  epLoss: z.number().nullable(),
  epBefore: z.number().nullable(),
  epAfter: z.number().nullable(),
  accuracy: z.number().nullable(),
  best: z.object({ uci: Uci, san: z.string(), line: z.array(z.string()) }).nullable(),
  evalAfter: Score.nullable(),
  lines: z.array(ReviewLine),
})
export type ReviewMove = z.infer<typeof ReviewMove>

export const KeyMoment = z.object({
  ply: Ply,
  label: z.enum(['brilliant', 'missed-win', 'blunder', 'turning-point']),
  /** Change in White's expected points caused by this move. */
  swing: z.number(),
  decisive: z.boolean(),
})

const Counts = z.record(MoveClassification, z.int().nonnegative())

/** GET /api/games/:id/review body. */
export const ReviewBody = z.object({
  gameId: GameId,
  engineVersion: z.string(),
  depth: z.int().positive(),
  multipv: z.int().positive(),
  thresholdsVersion: z.int(),
  moves: z.array(ReviewMove),
  accuracy: z.object({ w: z.number().min(0).max(100).nullable(), b: z.number().min(0).max(100).nullable() }),
  /** Fewer than 6 plies: accuracy hidden. */
  tooShort: z.boolean(),
  counts: z.object({ w: Counts, b: Counts }),
  keyMoments: z.array(KeyMoment),
  /** White's expected points for every position (moves + 1 entries); null where missing. */
  graph: z.array(z.number().nullable()),
  opening: z.object({ eco: z.string(), name: z.string() }).nullable(),
  createdAt: z.iso.datetime(),
})
export type ReviewBody = z.infer<typeof ReviewBody>
