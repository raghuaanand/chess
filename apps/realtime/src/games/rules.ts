import {
  applyMoveToClock,
  endOnAbort,
  endOnTimeout,
  replay,
  tryMove,
  type ClockConfig,
  type Colour,
  type GameEnd,
} from '@chess/chess-core'
import type { ErrorCode } from '@chess/protocol'
import { applyDailyMove } from './daily.js'
import { withEnd } from './finish.js'
import { colourOf, isOver, type GameRecord, type MoveEntry } from './types.js'

export interface MoveCommand {
  userId: string
  moveId: string
  ply: number
  uci: string
  clientThinkMs: number
  premove: boolean
}

export type MoveOutcome =
  | { kind: 'duplicate' }
  | { kind: 'error'; code: ErrorCode }
  /** The mover's time (or first-move window) had already run out: the game ends instead. */
  | { kind: 'timeout'; game: GameRecord; end: GameEnd }
  | { kind: 'ok'; game: GameRecord; move: MoveEntry; ply: number; declinedDrawBy?: Colour; end: GameEnd | null }

const MOVE_ERRORS: Record<string, ErrorCode> = {
  BAD_UCI: 'ILLEGAL_MOVE',
  ILLEGAL: 'ILLEGAL_MOVE',
  PROMOTION_REQUIRED: 'PROMOTION_REQUIRED',
  NOT_YOUR_TURN: 'NOT_YOUR_TURN',
  GAME_OVER: 'GAME_OVER',
}

/**
 * Pure move pipeline for one live/daily game (spec 04): who → duplicate → over → ply → turn → legality → clock.
 * Legality is checked before the clock so an illegal move never changes anything.
 */
export function applyMoveCommand(g: GameRecord, cmd: MoveCommand, now: number, clockCfg: ClockConfig): MoveOutcome {
  const mover = colourOf(g, cmd.userId)
  if (!mover) return { kind: 'error', code: 'NOT_A_PLAYER' }
  if (g.moveIds[cmd.moveId] !== undefined) return { kind: 'duplicate' }
  if (isOver(g)) return { kind: 'error', code: 'GAME_OVER' }
  if (cmd.ply !== g.moves.length) return { kind: 'error', code: 'STALE_PLY' }
  if (mover !== g.sideToMove) return { kind: 'error', code: 'NOT_YOUR_TURN' }

  const state = replay(g.initialFen, g.moves.map((m) => m.uci))
  const r = tryMove(state, cmd.uci, mover)
  if (!r.ok) return { kind: 'error', code: MOVE_ERRORS[r.code] ?? 'ILLEGAL_MOVE' }

  const tc = g.timeControl
  const c =
    tc.kind === 'live'
      ? applyMoveToClock(g.clock, { mover, nowMs: now, clientThinkMs: cmd.clientThinkMs, premove: cmd.premove }, clockCfg)
      : applyDailyMove(g.clock, mover, now, tc.daysPerMove)
  if (c.kind === 'not_your_turn') return { kind: 'error', code: 'NOT_YOUR_TURN' }
  if (c.kind === 'flagged') {
    const end = endOnTimeout(g.fen, c.side)
    return { kind: 'timeout', game: withEnd(g, end, now), end }
  }
  if (c.kind === 'first_move_timeout') {
    const end = endOnAbort()
    return { kind: 'timeout', game: withEnd(g, end, now), end }
  }

  const ply = g.moves.length
  const move: MoveEntry = {
    uci: r.move.uci,
    san: r.san,
    moveTimeMs: c.moveTimeMs,
    clockW: c.clock.remainingMs.w,
    clockB: c.clock.remainingMs.b,
    at: now,
  }
  const declinedDrawBy = g.drawOffer && g.drawOffer.by !== mover ? mover : undefined
  const started = ply + 1 >= 2
  let next: GameRecord = {
    ...g,
    fen: r.state.fen,
    sideToMove: r.state.sideToMove,
    moves: [...g.moves, move],
    moveIds: { ...g.moveIds, [cmd.moveId]: ply },
    clock: c.clock,
    status: started ? 'started' : 'created',
    startedAt: g.startedAt ?? (started ? now : null),
    drawOffer: declinedDrawBy ? null : g.drawOffer,
  }
  if (r.end) next = withEnd(next, r.end, now)
  return { kind: 'ok', game: next, move, ply, ...(declinedDrawBy ? { declinedDrawBy } : {}), end: r.end }
}

/** Which side made ply `p` (0-based) from a position where `first` moves first. */
export const colourOfPly = (first: Colour, p: number): Colour => (p % 2 === 0 ? first : first === 'w' ? 'b' : 'w')

/** Draw offer rules (spec 04): max N per player, and not twice without the opponent moving in between. */
export function canOfferDraw(g: GameRecord, by: Colour, maxOffers: number): ErrorCode | null {
  if (g.status !== 'started') return 'NOT_ALLOWED'
  if (g.drawOffer?.by === by) return 'DRAW_OFFER_LIMIT'
  if (g.drawOffers[by] >= maxOffers) return 'DRAW_OFFER_LIMIT'
  const last = g.lastDrawOfferPly[by]
  if (last !== null) {
    const first: Colour = g.initialFen.split(' ')[1] === 'b' ? 'b' : 'w'
    let opponentMoved = false
    for (let p = last; p < g.moves.length; p++) if (colourOfPly(first, p) !== by) opponentMoved = true
    if (!opponentMoved) return 'DRAW_OFFER_LIMIT'
  }
  return null
}
