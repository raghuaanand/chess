import { z } from 'zod'
import { GameId, MoveClassification, Uci, WdlPermille } from './common.js'
import { Ply } from './game.js'

export const ReviewProgress = z.object({ gameId: GameId, done: z.int().nonnegative(), total: z.int().nonnegative() })
export const ReviewReady = z.object({ gameId: GameId })

export const ReviewPv = z.object({ uci: z.array(Uci), cp: z.int().optional(), mate: z.int().optional() })

export const ReviewMove = z.object({
  ply: Ply,
  cp: z.int().optional(),
  mate: z.int().optional(),
  wdl: WdlPermille.optional(),
  bestUci: Uci.optional(),
  pvs: z.array(ReviewPv),
  classification: MoveClassification,
  /** Expected-points loss in [0, 1] for the mover. */
  epLoss: z.number().min(0).max(1),
  /** Lichess-style per-move accuracy in [0, 100]; null for forced moves. */
  acc: z.number().min(0).max(100).nullable(),
})

export const KeyMoment = z.object({
  ply: Ply,
  label: z.enum(['missed_win', 'blunder', 'turning_point', 'brilliant', 'decisive']),
  swing: z.number(),
})

export const ReviewBody = z.object({
  gameId: GameId,
  engineVersion: z.string(),
  depth: z.int().positive(),
  multipv: z.int().positive(),
  perMove: z.array(ReviewMove),
  accuracyWhite: z.number().min(0).max(100),
  accuracyBlack: z.number().min(0).max(100),
  keyMoments: z.array(KeyMoment),
  thresholdsVersion: z.string().optional(),
  createdAt: z.iso.datetime(),
})
export type ReviewBody = z.infer<typeof ReviewBody>
