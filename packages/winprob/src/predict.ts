import { baselineOutcome } from './baseline.js'
import { clockNudge } from './clock-nudge.js'
import { buildFeatures } from './features.js'
import { evaluateModel, type WinprobModel } from './model.js'
import type { Outcome, Prediction, PredictionInput } from './types.js'

export const V1_VERSION = 'v1-lichess-curve'

/** Below this, a side's clock is "nearly out" and a found mate is no longer treated as certain. */
export const MATE_CLOCK_GUARD_MS = 10_000
/**
 * Floor for the mating side's win chance when the engine sees a forced mate and the mater has time.
 * 0.90, not 0.99: on 365 held-out positions where Stockfish saw mate, the mating side won 89.3 %
 * (humans miss mates; see models/v2.md).
 */
export const MATE_FLOOR = 0.9

export interface PredictOptions {
  /** A loaded v2 model. Without one, the v1 baseline (+ clock nudge) is used. */
  model?: WinprobModel | null
  /** Apply the v1 clock nudge (default true). Only used by v1. */
  clockNudge?: boolean
}

/**
 * Win/draw/loss probabilities for a position. Pure; callers must check visibility first
 * (`canSeeEval`) — rule 6 in the root CLAUDE.md.
 *
 * - Daily games and positions without clocks always use v1 (spec 05 edge cases).
 * - v1: Lichess curve + engine WDL draw share + clock nudge heuristic.
 * - v2: model, then guardrails: a found mate gives the mating side ≥ 0.99 unless its clock is nearly out.
 */
export function predict(input: PredictionInput, opts: PredictOptions = {}): Prediction {
  const timed = input.category !== 'daily' && !!input.remainingMs
  if (!opts.model || !timed) {
    let o = baselineOutcome(input.eval)
    if (timed && opts.clockNudge !== false) o = clockNudge(o, input.remainingMs!)
    return { ...normalise(o), modelVersion: V1_VERSION }
  }
  const x = buildFeatures(input, opts.model.features)
  let o = evaluateModel(opts.model, x)
  o = mateGuard(o, input)
  return { ...normalise(o), modelVersion: `${opts.model.name}@${opts.model.version}` }
}

function mateGuard(o: Outcome, input: PredictionInput): Outcome {
  const mate = input.eval.mate
  if (!mate || !input.remainingMs) return o
  const winner = mate > 0 ? 'w' : 'b'
  const clock = winner === 'w' ? input.remainingMs.w : input.remainingMs.b
  if (clock < MATE_CLOCK_GUARD_MS) return o
  const pWin = winner === 'w' ? o.w : o.b
  if (pWin >= MATE_FLOOR) return o
  const rest = 1 - MATE_FLOOR
  const others = 1 - pWin
  const scale = others > 0 ? rest / others : 0
  return winner === 'w'
    ? { w: MATE_FLOOR, d: o.d * scale, b: o.b * scale }
    : { b: MATE_FLOOR, d: o.d * scale, w: o.w * scale }
}

function normalise(o: Outcome): Outcome {
  const w = Math.max(0, o.w)
  const d = Math.max(0, o.d)
  const b = Math.max(0, o.b)
  const s = w + d + b
  return s > 0 ? { w: w / s, d: d / s, b: b / s } : { w: 1 / 3, d: 1 / 3, b: 1 / 3 }
}
