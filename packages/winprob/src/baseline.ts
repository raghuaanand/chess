import type { EngineEval, Outcome } from './types.js'

/**
 * Lichess win% curve. Verified 2026-12-13 in lichess-org/scalachess
 * core/src/main/scala/eval.scala (`WinPercent.fromCentiPawns`, MULTIPLIER from lila PR #11148).
 */
export const LICHESS_MULTIPLIER = -0.00368208
/** `Eval.Cp.CEILING` in scalachess. Mate maps to ±CP_CEILING. */
export const CP_CEILING = 1000

export function clampCp(cp: number): number {
  return Math.max(-CP_CEILING, Math.min(CP_CEILING, cp))
}

/** Winning chances in [-1, 1] for White. */
export function winningChances(cpWhitePov: number): number {
  const cp = clampCp(cpWhitePov)
  const chances = 2 / (1 + Math.exp(LICHESS_MULTIPLIER * cp)) - 1
  return Math.max(-1, Math.min(1, chances))
}

/** Win percent for White in [0, 100]. cp is White POV; clamped to ±1000. */
export function winPercentFromCp(cpWhitePov: number): number {
  return 50 + 50 * winningChances(cpWhitePov)
}

/** Converts a White-POV eval (cp or mate) to an equivalent centipawn value (mate → ±1000). */
export function evalToCp(e: EngineEval): number {
  if (e.mate !== undefined && e.mate !== null) return e.mate > 0 ? CP_CEILING : -CP_CEILING
  return clampCp(e.cp ?? 0)
}

/** Win percent for White from a cp-or-mate eval. */
export function winPercentFromEval(e: EngineEval): number {
  return winPercentFromCp(evalToCp(e))
}

/** Expected points (0..1) for White from centipawns. */
export function expectedPointsFromCp(cpWhitePov: number): number {
  return winPercentFromCp(cpWhitePov) / 100
}

/** Expected points (0..1) for `colour` from a White-POV eval. */
export function expectedPointsFor(e: EngineEval, colour: 'w' | 'b'): number {
  const white = winPercentFromEval(e) / 100
  return colour === 'w' ? white : 1 - white
}

/** Engine WDL (per mille, White POV) → probabilities. Returns null if missing or invalid. */
export function fromEngineWdl(wdl: EngineEval['wdl']): Outcome | null {
  if (!wdl) return null
  const total = wdl.w + wdl.d + wdl.l
  if (!(total > 0) || wdl.w < 0 || wdl.d < 0 || wdl.l < 0) return null
  return { w: wdl.w / total, d: wdl.d / total, b: wdl.l / total }
}

/**
 * Converts an engine score reported from the side to move's point of view
 * (as UCI engines report it) to White's point of view.
 * Stockfish reports `mate 0` when the side to move is already checkmated.
 */
export function toWhitePov(
  stm: { cp?: number | null; mate?: number | null; wdl?: { w: number; d: number; l: number } | null },
  sideToMove: 'w' | 'b',
): EngineEval {
  const flip = sideToMove === 'b'
  const out: EngineEval = {}
  if (stm.mate !== undefined && stm.mate !== null) {
    // mate 0: side to move is mated, so the other side won.
    const m = stm.mate === 0 ? -1 : stm.mate
    out.mate = flip ? -m : m
  } else if (stm.cp !== undefined && stm.cp !== null) {
    out.cp = flip ? -stm.cp : stm.cp
  }
  if (stm.wdl) out.wdl = flip ? { w: stm.wdl.l, d: stm.wdl.d, l: stm.wdl.w } : { ...stm.wdl }
  return out
}

/**
 * v1 outcome from the engine alone (spec 05, "Version 1" steps 2–3):
 * draw share from the engine WDL when present, the rest split by the Lichess win% curve.
 */
export function baselineOutcome(e: EngineEval): Outcome {
  const p = winPercentFromEval(e) / 100
  const wdl = fromEngineWdl(e.wdl)
  const d = wdl ? wdl.d : 0
  return { w: (1 - d) * p, d, b: (1 - d) * (1 - p) }
}
