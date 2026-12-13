import type { Colour, Result, Termination } from '@chess/chess-core'

/**
 * A Practice Arena session in Redis `practice:<id>` (versioned JSON, see cas.ts; 24 h TTL — spec 07).
 * apps/web creates it on POST /api/practice with casSet-compatible layout: HSET practice:<id> v 1 s <json>.
 */
export interface PracticeRecord {
  id: string
  userId: string
  initialFen: string
  moves: string[]
  sans: string[]
  userColour: Colour
  /** 1..10 (spec 07 strength table). */
  level: number
  mode: 'free' | 'replay'
  replay?: {
    /** The real game's moves from initialFen onwards. */
    realMoves: string[]
    /** Strength after the user leaves the real game. */
    targetElo?: number
    libraryGameId?: string
    onBook: boolean
    deviation?: { ply: number; realSan: string }
  }
  status: 'active' | 'ended'
  result?: Result
  termination?: Termination
  createdAt: number
  /** Seed for reproducible weak-level randomness. */
  seed: number
}

export const PRACTICE_TTL_MS = 24 * 3600_000
