import { Chess } from 'chess.js'
import { canStillMate, isInsufficientMaterial } from './can-still-mate.js'
import { applyUci, type GameState, type MoveError, type PlayedMove } from './game.js'
import { other, winFor, type Colour, type GameEnd } from './types.js'

/**
 * Which draw rules end the game on their own.
 * Online play (Lichess, and we believe Chess.com) ends on threefold and 50 moves automatically
 * (spec 04, parity "verify"). Fivefold and 75 moves always end the game (FIDE).
 */
export interface EndRules {
  autoThreefold: boolean
  autoFiftyMoves: boolean
}

// PARITY: unconfirmed (automatic vs claim) — docs/research/chesscom-parity.md
export const DEFAULT_END_RULES: EndRules = { autoThreefold: true, autoFiftyMoves: true }

function halfmoveClock(fen: string): number {
  return Number(fen.trim().split(/\s+/)[4] ?? 0)
}

/** How many times the current position has occurred (including now). */
export function repetitionCount(state: GameState): number {
  const current = state.positionKeys[state.positionKeys.length - 1]
  return state.positionKeys.filter((k) => k === current).length
}

/**
 * Has the game ended by the rules of play after the last move?
 * Order (chess-domain skill): checkmate → stalemate → insufficient → repetition → move-count rules.
 */
export function gameEnd(state: GameState, rules: EndRules = DEFAULT_END_RULES): GameEnd | null {
  const chess = new Chess(state.fen)
  if (chess.isCheckmate()) {
    return { result: winFor(other(state.sideToMove)), termination: 'checkmate', winner: other(state.sideToMove) }
  }
  if (chess.isStalemate()) return draw('stalemate')
  if (isInsufficientMaterial(state.fen)) return draw('insufficient')
  const reps = repetitionCount(state)
  if (reps >= 5 || (rules.autoThreefold && reps >= 3)) return draw('repetition')
  const hm = halfmoveClock(state.fen)
  if (hm >= 150 || (rules.autoFiftyMoves && hm >= 100)) return draw('fifty_moves')
  return null
}

function draw(termination: GameEnd['termination']): GameEnd {
  return { result: '1/2-1/2', termination, winner: null }
}

/**
 * The server's move check: right player, game not over, legal move.
 * `by` is the colour of the player sending the move (omit to skip the turn check).
 */
export function tryMove(
  state: GameState,
  uci: string,
  by?: Colour,
  rules: EndRules = DEFAULT_END_RULES,
):
  | { ok: true; state: GameState; san: string; move: PlayedMove; end: GameEnd | null }
  | { ok: false; code: MoveError } {
  if (gameEnd(state, rules)) return { ok: false, code: 'GAME_OVER' }
  if (by !== undefined && by !== state.sideToMove) return { ok: false, code: 'NOT_YOUR_TURN' }
  const r = applyUci(state, uci)
  if (!r.ok) return r
  return { ok: true, state: r.state, san: r.move.san, move: r.move, end: gameEnd(r.state, rules) }
}

/** `flagged` ran out of time. They lose unless the opponent cannot possibly mate (FIDE 6.9). */
export function endOnTimeout(fen: string, flagged: Colour): GameEnd {
  const opponent = other(flagged)
  if (!canStillMate(fen, opponent)) return draw('timeout_vs_insufficient')
  return { result: winFor(opponent), termination: 'timeout', winner: opponent }
}

/** `absent` left the game and the opponent claimed. Same material rule as a timeout (spec 04). */
export function endOnAbandon(fen: string, absent: Colour): GameEnd {
  const opponent = other(absent)
  if (!canStillMate(fen, opponent)) return draw('abandoned')
  return { result: winFor(opponent), termination: 'abandoned', winner: opponent }
}

export function endOnResign(resigning: Colour): GameEnd {
  const opponent = other(resigning)
  return { result: winFor(opponent), termination: 'resign', winner: opponent }
}

export function endOnAgreement(): GameEnd {
  return draw('agreement')
}

export function endOnAbort(): GameEnd {
  return { result: null, termination: 'aborted', winner: null }
}

/**
 * Abort is allowed until both players have made their first move (spec 04).
 * `ply` = number of half-moves played from the game's start.
 */
export function canAbort(ply: number): boolean {
  return ply < 2
}
