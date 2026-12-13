import { z } from 'zod'
import { Fen, GameId, PracticeId, Result, San, Termination, Uci } from './common.js'
import { Ply } from './game.js'

export const PracticeLevel = z.int().min(1).max(10)

/** practice:join is not in spec 07 yet; needed for reconnect. Add to the spec before use. */
export const PracticeJoin = z.object({ practiceId: PracticeId })
export const PracticeJoinAck = z.object({
  practiceId: PracticeId,
  initialFen: Fen,
  moves: z.array(Uci),
  fen: Fen,
  ply: Ply,
  level: PracticeLevel,
})

export const PracticeMove = z.object({ practiceId: PracticeId, ply: Ply, uci: Uci })
export const PracticeMoveAck = z.object({})
export const PracticeTakeback = z.object({ practiceId: PracticeId })
export const PracticeTakebackAck = z.object({ ply: Ply, fen: Fen })
export const PracticeHint = z.object({ practiceId: PracticeId })
export const PracticeHintAck = z.object({ uci: Uci })
export const PracticeResign = z.object({ practiceId: PracticeId })
export const PracticeResignAck = z.object({})

export const PracticeMoved = z.object({
  practiceId: PracticeId,
  ply: Ply,
  uci: Uci,
  san: San,
  fen: Fen,
  /** Replay mode: still following the real game. */
  onBook: z.boolean().optional(),
  /** Replay mode: set once, at the ply where the user left the real game. */
  deviation: z.object({ ply: Ply, realSan: San }).optional(),
})

export const PracticeEnd = z.object({
  practiceId: PracticeId,
  result: Result,
  termination: Termination,
  gameId: GameId,
})
