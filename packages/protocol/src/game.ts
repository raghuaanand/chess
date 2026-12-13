import { z } from 'zod'
import {
  Category,
  Colour,
  Fen,
  GameId,
  GameStatus,
  MoveId,
  PlayerInfo,
  RatingChange,
  RemainingMs,
  Result,
  San,
  ServerTime,
  Termination,
  TimeControl,
  Uci,
} from './common.js'

/** Ply = 0-based half-move index. A move command's `ply` is the index the move will take (= moves so far). */
export const Ply = z.int().nonnegative()

export const ClockFields = {
  remainingMs: RemainingMs,
  sideToMove: Colour,
  serverNow: ServerTime,
}

export const MoveRecord = z.object({ ply: Ply, san: San, uci: Uci, moveTimeMs: z.int().nonnegative().optional() })

/** Full state, sent as the game:join ack (players, spectators and resync). */
export const GameState = z.object({
  gameId: GameId,
  status: GameStatus,
  white: PlayerInfo,
  black: PlayerInfo,
  timeControl: TimeControl,
  category: Category,
  rated: z.boolean(),
  initialFen: Fen,
  moves: z.array(MoveRecord),
  fen: Fen,
  /** Number of moves played = ply of the next move. */
  ply: Ply,
  ...ClockFields,
  /** Clocks run only after both first moves; until then this deadline applies (spec 03). */
  firstMoveDeadline: ServerTime.optional(),
  drawOfferBy: Colour.optional(),
  rematchOfferBy: Colour.optional(),
  opponentConnected: z.boolean().optional(),
  claimableAt: ServerTime.optional(),
  result: Result.optional(),
  termination: Termination.optional(),
  /** Whether this viewer may receive eval:update (spec 05 canSeeEval). */
  evalVisible: z.boolean(),
  /** Set only for players: which colour the viewer plays. */
  you: Colour.optional(),
})
export type GameState = z.infer<typeof GameState>

const ById = z.object({ gameId: GameId })
const Empty = z.object({})

// game:join → ack { state }
export const GameJoin = ById
export const GameJoinAck = z.object({ state: GameState })

// game:move
export const GameMove = z.object({
  gameId: GameId,
  moveId: MoveId,
  ply: Ply,
  uci: Uci,
  clientThinkMs: z.int().min(0).max(24 * 3600_000),
  premove: z.boolean(),
})
export const GameMoveAck = Empty

// simple commands with { gameId } → ack {}
export const GameAbort = ById
export const GameResign = ById
export const GameDrawOffer = ById
export const GameDrawAccept = ById
export const GameDrawDecline = ById
export const GameClaimWin = ById
export const GameClaimDraw = ById
export const GameRematchOffer = ById
export const GameRematchAccept = ById
export const GameRematchDecline = ById
export const EmptyAck = Empty
export const RematchAcceptAck = z.object({ gameId: GameId })

// ---- facts (S→C); every one carries gameId + ply ----

export const GameStart = z.object({
  gameId: GameId,
  ply: Ply,
  white: PlayerInfo,
  black: PlayerInfo,
  timeControl: TimeControl,
  category: Category,
  rated: z.boolean(),
  initialFen: Fen,
  ...ClockFields,
  firstMoveDeadline: ServerTime.optional(),
})

export const GameMoved = z.object({
  gameId: GameId,
  ply: Ply,
  san: San,
  uci: Uci,
  fen: Fen,
  /** Echo of the mover's moveId so the mover can match its pending move. */
  moveId: MoveId.optional(),
  ...ClockFields,
  firstMoveDeadline: ServerTime.optional(),
})

export const GameClock = z.object({ gameId: GameId, ply: Ply, ...ClockFields })

export const GameDrawOffered = z.object({ gameId: GameId, ply: Ply, by: Colour })
export const GameDrawDeclined = z.object({ gameId: GameId, ply: Ply, by: Colour })

export const GameOpponentConnection = z.object({
  gameId: GameId,
  ply: Ply,
  connected: z.boolean(),
  claimableAt: ServerTime.optional(),
})

export const GameEnd = z.object({
  gameId: GameId,
  ply: Ply,
  result: Result,
  termination: Termination,
  winner: Colour.optional(),
  remainingMs: RemainingMs,
  ratingChanges: z.array(RatingChange).optional(),
  reviewQueued: z.boolean(),
})

export const GameRematchOffered = z.object({ gameId: GameId, ply: Ply, by: Colour })
export const GameRematchDeclined = z.object({ gameId: GameId, ply: Ply, by: Colour })
