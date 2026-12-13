import { remainingAt } from '@chess/chess-core'
import type { GameState } from '@chess/protocol'
import { canSeeEval, type EvalGameContext } from '@chess/winprob'
import { colourOf, isOver, type GameRecord } from './types.js'

export function clockFields(g: GameRecord, now: number) {
  const remainingMs = isOver(g) ? { ...g.clock.remainingMs } : remainingAt(g.clock, now)
  return { remainingMs, sideToMove: g.sideToMove, serverNow: now }
}

export function evalContext(g: GameRecord): EvalGameContext {
  return { kind: 'live', status: g.status, rated: g.rated, bothPlayersOptedIn: g.evalOptIn }
}

export function claimableAt(g: GameRecord, absent: 'w' | 'b', claimAfterMs: number): number | null {
  const at = g.disconnectedAt[absent]
  return at === null ? null : at + claimAfterMs
}

/** Full state for `game:join` (players, spectators, resync). */
export function toGameState(g: GameRecord, viewerId: string | null, now: number, claimAfterMs: number): GameState {
  const you = viewerId ? colourOf(g, viewerId) : null
  const role = you ? 'player' : 'spectator'
  const state: GameState = {
    gameId: g.id,
    status: g.status,
    white: g.white,
    black: g.black,
    timeControl: g.timeControl,
    category: g.category,
    rated: g.rated,
    initialFen: g.initialFen,
    moves: g.moves.map((m, ply) => ({ ply, san: m.san, uci: m.uci, moveTimeMs: m.moveTimeMs })),
    fen: g.fen,
    ply: g.moves.length,
    ...clockFields(g, now),
    evalVisible: canSeeEval({ role }, evalContext(g)),
  }
  if (g.clock.firstMoveDeadlineAt !== null && !isOver(g)) state.firstMoveDeadline = g.clock.firstMoveDeadlineAt
  if (g.drawOffer && !isOver(g)) state.drawOfferBy = g.drawOffer.by
  if (g.rematch && g.rematch.expiresAt > now && !g.rematch.gameId) state.rematchOfferBy = g.rematch.by
  if (g.end) {
    state.result = g.end.result ?? '*'
    state.termination = g.end.termination
  }
  if (you) {
    state.you = you
    const opp = you === 'w' ? 'b' : 'w'
    state.opponentConnected = g.disconnectedAt[opp] === null
    const c = claimableAt(g, opp, claimAfterMs)
    if (c !== null && !isOver(g)) state.claimableAt = c
  }
  return state
}
