import { replay } from '@chess/chess-core'
import { DEFAULT_MODEL, predict, toDisplayPercents, whiteScore, type Outcome } from '@chess/winprob'
import type { GameState } from '@chess/protocol'
import type { EvalInfo } from './store'

/**
 * Recompute win/draw/loss from the last engine features with the clocks as they are now, so the
 * numbers move between engine updates as time runs (spec 05). Falls back to the server's numbers.
 */
export function liveOutcome(
  ev: EvalInfo,
  s: Pick<GameState, 'initialFen' | 'white' | 'black' | 'timeControl' | 'category' | 'status'>,
  ucis: readonly string[],
  clocks: { w: number; b: number } | null,
): Outcome {
  if (s.status !== 'started' || s.timeControl.kind !== 'live' || !clocks || ev.ply > ucis.length)
    return ev.prob
  try {
    const fen = replay(s.initialFen, ucis.slice(0, ev.ply)).fen
    const f = ev.features
    return predict(
      {
        eval: { cp: f.cp, mate: f.mate, wdl: f.wdl },
        fen,
        ply: ev.ply,
        sideToMove: f.sideToMove,
        ratingWhite: s.white.rating,
        ratingBlack: s.black.rating,
        remainingMs: clocks,
        baseMs: s.timeControl.baseMs,
        incrementMs: s.timeControl.incrementMs,
        category: s.category,
      },
      { model: DEFAULT_MODEL },
    )
  } catch {
    return ev.prob
  }
}

export function displayOutcome(
  o: Outcome,
  mate: number | null,
): { pct: { w: number; d: number; b: number }; whiteBar: number } {
  return { pct: toDisplayPercents(o, { forcedMate: mate !== null }), whiteBar: whiteScore(o) }
}
