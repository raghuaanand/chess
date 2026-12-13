import { z } from 'zod'
import { Colour, GameId, Wdl, WdlPermille } from './common.js'
import { Ply } from './game.js'

/** Engine output for one position, White's point of view. Browser combines it with clocks/ratings (spec 05). */
export const EngineFeatures = z.object({
  cp: z.int().min(-1000).max(1000),
  mate: z.int().nullable(),
  wdl: WdlPermille,
  depth: z.int().nonnegative(),
  sideToMove: Colour,
})
export type EngineFeatures = z.infer<typeof EngineFeatures>

export const EvalSubscribe = z.object({ gameId: GameId })
export const EvalUnsubscribe = z.object({ gameId: GameId })

export const EvalUpdate = z.object({
  gameId: GameId,
  ply: Ply,
  cp: z.int().min(-1000).max(1000),
  mate: z.int().optional(),
  wdl: WdlPermille,
  depth: z.int().nonnegative(),
  features: EngineFeatures,
  /** White win / draw / Black win. */
  prob: Wdl,
  modelVersion: z.string().min(1).max(64),
})
