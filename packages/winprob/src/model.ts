import { FEATURE_NAMES } from './features.js'
import type { Outcome } from './types.js'

/**
 * Model file format (JSON), version 1. Written by tools/winprob-training, read here.
 *
 * {
 *   "schema": "chess-winprob-model", "schemaVersion": 1,
 *   "name": "winprob-v2", "version": "2026-12-13", "placeholder": false,
 *   "type": "mlr",                                   // multinomial logistic regression
 *   "classes": ["w", "d", "b"],
 *   "features": ["cpClamped", ...],                   // names from FEATURE_NAMES, in order
 *   "scaler": { "mean": [...], "std": [...] },        // z = (x - mean) / std
 *   "coef": [[...], [...], [...]],                    // one row per class, one column per feature
 *   "intercept": [a, b, c],
 *   "calibration": { "type": "none" }
 *                | { "type": "temperature", "T": 1.07 }
 *                | { "type": "isotonic", "perClass": [{ "x": [...], "y": [...] }, ×3] }
 * }
 *
 * Gradient-boosted trees ("type": "gbdt") will be added when training produces them.
 */
export interface IsotonicCurve {
  x: number[]
  y: number[]
}

export type Calibration =
  | { type: 'none' }
  | { type: 'temperature'; T: number }
  | { type: 'isotonic'; perClass: [IsotonicCurve, IsotonicCurve, IsotonicCurve] }

export interface MlrModel {
  schema: 'chess-winprob-model'
  schemaVersion: 1
  name: string
  version: string
  placeholder?: boolean
  type: 'mlr'
  classes: ['w', 'd', 'b']
  features: string[]
  scaler: { mean: number[]; std: number[] }
  coef: [number[], number[], number[]]
  intercept: [number, number, number]
  calibration: Calibration
}

export type WinprobModel = MlrModel

export class ModelError extends Error {}

/** Validates an unknown JSON value as a model. Throws ModelError with a reason. */
export function loadModel(json: unknown): WinprobModel {
  const m = json as Partial<MlrModel>
  const fail = (why: string): never => {
    throw new ModelError(`Invalid winprob model: ${why}`)
  }
  if (!m || typeof m !== 'object') fail('not an object')
  if (m.schema !== 'chess-winprob-model') fail('schema must be "chess-winprob-model"')
  if (m.schemaVersion !== 1) fail(`unsupported schemaVersion ${String(m.schemaVersion)}`)
  if (m.type !== 'mlr') fail(`unsupported model type ${String(m.type)}`)
  const n = m.features?.length ?? 0
  if (!n) fail('no features')
  for (const f of m.features ?? []) if (!(FEATURE_NAMES as readonly string[]).includes(f)) fail(`unknown feature ${f}`)
  if (m.scaler?.mean.length !== n || m.scaler?.std.length !== n) fail('scaler size mismatch')
  if (m.scaler?.std.some((s) => !(s > 0))) fail('scaler std must be > 0')
  if (m.coef?.length !== 3 || m.coef.some((row) => row.length !== n)) fail('coef must be 3 × features')
  if (m.intercept?.length !== 3) fail('intercept must have 3 values')
  const c = m.calibration
  if (!c) fail('missing calibration')
  if (c?.type === 'temperature' && !(c.T > 0)) fail('temperature must be > 0')
  if (c?.type === 'isotonic') {
    if (c.perClass?.length !== 3) fail('isotonic needs 3 curves')
    for (const k of c.perClass) {
      if (k.x.length < 2 || k.x.length !== k.y.length) fail('isotonic curve needs ≥ 2 matching points')
      for (let i = 1; i < k.x.length; i++) if (k.x[i]! < k.x[i - 1]!) fail('isotonic x must be sorted')
    }
  }
  return m as MlrModel
}

function softmax(logits: number[]): number[] {
  const max = Math.max(...logits)
  const ex = logits.map((l) => Math.exp(l - max))
  const sum = ex.reduce((a, b) => a + b, 0)
  return ex.map((e) => e / sum)
}

/** Piecewise-linear interpolation, flat outside the range (as sklearn IsotonicRegression clip mode). */
export function interpolate(curve: IsotonicCurve, v: number): number {
  const { x, y } = curve
  if (v <= x[0]!) return y[0]!
  const last = x.length - 1
  if (v >= x[last]!) return y[last]!
  let lo = 0
  let hi = last
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1
    if (x[mid]! <= v) lo = mid
    else hi = mid
  }
  const x0 = x[lo]!
  const x1 = x[hi]!
  if (x1 === x0) return y[lo]!
  return y[lo]! + ((y[hi]! - y[lo]!) * (v - x0)) / (x1 - x0)
}

/** Evaluates the model on a feature vector ordered as `model.features`. */
export function evaluateModel(model: WinprobModel, x: number[]): Outcome {
  const z = x.map((v, i) => (v - model.scaler.mean[i]!) / model.scaler.std[i]!)
  let logits = model.coef.map((row, k) => row.reduce((acc, c, i) => acc + c * z[i]!, model.intercept[k]!))
  const cal = model.calibration
  if (cal.type === 'temperature') logits = logits.map((l) => l / cal.T)
  let p = softmax(logits)
  if (cal.type === 'isotonic') {
    p = p.map((pk, k) => Math.max(0, interpolate(cal.perClass[k as 0 | 1 | 2], pk)))
    const s = p.reduce((a, b) => a + b, 0)
    p = s > 0 ? p.map((pk) => pk / s) : [1 / 3, 1 / 3, 1 / 3]
  }
  return { w: p[0]!, d: p[1]!, b: p[2]! }
}
