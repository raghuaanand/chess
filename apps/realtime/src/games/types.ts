import type { ClockState, Colour, GameEnd, TimeControl, Category } from '@chess/chess-core'
import type { PlayerInfo } from '@chess/protocol'

export type GameStatus = 'created' | 'started' | 'ended' | 'aborted'

export interface MoveEntry {
  uci: string
  san: string
  /** Time charged to the mover (ms). */
  moveTimeMs: number
  /** Both clocks after the move (ms). */
  clockW: number
  clockB: number
  at: number
}

/** The live game as stored in Redis `game:<id>` (versioned, see cas.ts). */
export interface GameRecord {
  id: string
  white: PlayerInfo
  black: PlayerInfo
  timeControl: TimeControl
  category: Category
  rated: boolean
  /** Both players switched on live win % before the game (spec 05). Always false until the UI offers it. */
  evalOptIn: boolean
  initialFen: string
  fen: string
  sideToMove: Colour
  moves: MoveEntry[]
  /** moveId → ply, for idempotent retries. */
  moveIds: Record<string, number>
  status: GameStatus
  clock: ClockState
  createdAt: number
  startedAt: number | null
  endedAt: number | null
  end: GameEnd | null
  drawOffer: { by: Colour; ply: number } | null
  drawOffers: { w: number; b: number }
  /** Ply count when each side last offered a draw. */
  lastDrawOfferPly: { w: number | null; b: number | null }
  /** When each player's last socket went away (null = connected). */
  disconnectedAt: { w: number | null; b: number | null }
  rematch: { by: Colour; expiresAt: number; gameId?: string } | null
  /** Set once the Postgres transaction succeeded. */
  persisted: boolean
  ratingChanges?: { userId: string; before: number; after: number; delta: number; provisional: boolean }[]
  reviewQueued?: boolean
  challengeId?: string
}

export const colourOf = (g: GameRecord, userId: string): Colour | null =>
  g.white.userId === userId ? 'w' : g.black.userId === userId ? 'b' : null

export const playerOf = (g: GameRecord, c: Colour): PlayerInfo => (c === 'w' ? g.white : g.black)

export const isLive = (g: GameRecord) => g.timeControl.kind === 'live'

export const isOver = (g: GameRecord) => g.status === 'ended' || g.status === 'aborted'
