import { z } from 'zod'
import { Category, Cursor, Fen, GameId, PlayerInfo, Result, Termination, TimeControl, Username } from '../common.js'
import { MoveRecord } from '../game.js'
import { ReviewBody } from '../review.js'

export const GameSummary = z.object({
  gameId: GameId,
  white: PlayerInfo,
  black: PlayerInfo,
  timeControl: TimeControl,
  category: Category,
  rated: z.boolean(),
  result: Result,
  termination: Termination,
  endedAt: z.iso.datetime(),
  source: z.enum(['live', 'practice']),
})

// GET /api/games/:id
export const GameDetailResponse = GameSummary.extend({
  initialFen: Fen,
  pgn: z.string(),
  moves: z.array(MoveRecord.extend({ clockWhiteMs: z.int(), clockBlackMs: z.int() })),
  startedAt: z.iso.datetime(),
  whiteRatingBefore: z.int().nullable(),
  whiteRatingAfter: z.int().nullable(),
  blackRatingBefore: z.int().nullable(),
  blackRatingAfter: z.int().nullable(),
})

// GET /api/users/:username/games?cursor&category&result
export const GameHistoryParams = z.object({ username: Username })
export const GameHistoryQuery = z.object({
  cursor: Cursor.optional(),
  category: Category.optional(),
  result: z.enum(['win', 'loss', 'draw']).optional(),
})
export const GameHistoryResponse = z.object({ games: z.array(GameSummary), nextCursor: Cursor.nullable() })

// GET /api/games/:id/review → 200 ReviewBody, or 202 { status }
export const ReviewStatus = z.enum(['queued', 'in_progress', 'failed', 'unavailable'])
export const ReviewPendingResponse = z.object({
  status: ReviewStatus,
  done: z.int().optional(),
  total: z.int().optional(),
})
export const ReviewResponse = ReviewBody
// POST /api/games/:id/review → 202
export const ReviewRequestResponse = z.object({ status: ReviewStatus })
