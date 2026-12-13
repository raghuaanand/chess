import { z } from 'zod'
import { Colour, Cursor, Fen, GameId, LibraryGameId, PracticeId, TimeControl } from '../common.js'
import { PracticeLevel } from '../practice.js'

export const PracticeStart = z.discriminatedUnion('type', [
  z.object({ type: z.literal('standard') }),
  z.object({ type: z.literal('fen'), fen: Fen }),
  z.object({ type: z.literal('pgn'), pgn: z.string().min(1).max(1_000_000), ply: z.int().nonnegative() }),
  z.object({ type: z.literal('opening'), eco: z.string().regex(/^[A-E]\d\d$/), name: z.string().max(200).optional() }),
  z.object({ type: z.literal('game'), gameId: GameId, ply: z.int().nonnegative() }),
  z.object({ type: z.literal('library'), libraryGameId: LibraryGameId, ply: z.int().nonnegative() }),
])

// POST /api/practice
export const PracticeCreateRequest = z
  .object({
    start: PracticeStart,
    colour: Colour,
    level: PracticeLevel,
    timeControl: TimeControl.optional(),
    mode: z.enum(['free', 'replay']),
  })
  .refine((r) => r.mode === 'free' || r.start.type === 'library' || r.start.type === 'game' || r.start.type === 'pgn', {
    message: 'replay mode needs a real game (library, own game or PGN)',
    path: ['mode'],
  })
export const PracticeCreateResponse = z.object({ practiceId: PracticeId })

export const LibraryGame = z.object({
  libraryGameId: LibraryGameId,
  white: z.string(),
  black: z.string(),
  whiteElo: z.int().nullable(),
  blackElo: z.int().nullable(),
  event: z.string().nullable(),
  date: z.string().nullable(),
  eco: z.string().nullable(),
  result: z.string(),
  plies: z.int(),
})

// GET /api/library/games?q&eco&from&to&minElo&cursor
export const LibrarySearchQuery = z.object({
  q: z.string().max(100).optional(),
  eco: z.string().max(3).optional(),
  from: z.coerce.number().int().optional(),
  to: z.coerce.number().int().optional(),
  minElo: z.coerce.number().int().optional(),
  cursor: Cursor.optional(),
})
export const LibrarySearchResponse = z.object({ games: z.array(LibraryGame), nextCursor: Cursor.nullable() })

// GET /api/openings?q=
export const OpeningsQuery = z.object({ q: z.string().trim().min(1).max(100) })
export const OpeningsResponse = z.object({
  openings: z.array(z.object({ eco: z.string(), name: z.string(), uci: z.array(z.string()), fen: Fen })),
})
