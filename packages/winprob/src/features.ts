import { evalToCp, fromEngineWdl } from './baseline.js'
import type { PredictionInput } from './types.js'

/**
 * v2 feature set (spec 05 "Features", skill win-probability/references/v2-model.md).
 * `tools/winprob-training` must compute exactly the same values; the golden parity test checks it.
 */
export const FEATURE_NAMES = [
  'wdlW', // engine WDL, fraction 0..1, White POV
  'wdlD',
  'wdlB',
  'cpClamped', // White POV, clamped ±1000, mate → ±1000
  'mateFlag', // 1 if a forced mate was found (either side)
  'mateDistance', // signed: + White mates in N, − Black mates in N, 0 none
  'ratingWhite', // clamped 400..2800
  'ratingBlack',
  'ratingDiff', // White − Black after clamping
  'logTimeW', // log1p(remaining seconds)
  'logTimeB',
  'timeShareW', // remW / (remW + remB); 0.5 when both are 0
  'incSec',
  'baseSec',
  'sideToMove', // 1 White, 0 Black
  'ply',
  'phase', // 0 opening … 1 pure endgame, from non-pawn material
  'materialDiff', // pawns, White POV (P1 N3 B3 R5 Q9)
  'inTimeTroubleW', // remaining < 10 s + 2·increment
  'inTimeTroubleB',
  'secPerMoveW', // remaining s / max(10, 40 − moveNumber/2)
  'secPerMoveB',
  'cpXPhase', // interactions for the logistic model
  'cpXTimeShare',
  'ratingDiffXTimeShare',
] as const

export type FeatureName = (typeof FEATURE_NAMES)[number]
export type FeatureRecord = Record<FeatureName, number>

export const RATING_RANGE = { min: 400, max: 2800 } as const
const PIECE_VALUE: Record<string, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 }
/** Non-pawn material at the start: 2 × (2N + 2B + 2R + Q) = 62. */
const START_NON_PAWN = 62

export interface MaterialCount {
  white: number
  black: number
  nonPawn: number
}

/** Counts material from the piece-placement field of a FEN. */
export function materialFromFen(fen: string): MaterialCount {
  const placement = fen.trim().split(/\s+/)[0] ?? ''
  let white = 0
  let black = 0
  let nonPawn = 0
  for (const ch of placement) {
    const lower = ch.toLowerCase()
    const v = PIECE_VALUE[lower]
    if (v === undefined) continue
    if (ch === lower) black += v
    else white += v
    if (lower !== 'p' && lower !== 'k') nonPawn += v
  }
  return { white, black, nonPawn }
}

/** 0 = full non-pawn material (opening), 1 = none left (pure pawn/king endgame). */
export function phaseFromNonPawn(nonPawn: number): number {
  return 1 - Math.min(1, nonPawn / START_NON_PAWN)
}

const clampRating = (r: number) => Math.max(RATING_RANGE.min, Math.min(RATING_RANGE.max, r))

/** Named features. Daily/untimed games get neutral time features (spec: v1 is used for them anyway). */
export function extractFeatures(input: PredictionInput): FeatureRecord {
  const cp = evalToCp(input.eval)
  const wdl = fromEngineWdl(input.eval.wdl)
  // Without engine WDL, fall back to the Lichess curve with no draw share.
  const pWhite = (1 + (2 / (1 + Math.exp(-0.00368208 * cp)) - 1)) / 2
  const wdlW = wdl ? wdl.w : pWhite
  const wdlD = wdl ? wdl.d : 0
  const wdlB = wdl ? wdl.b : 1 - pWhite
  const mate = input.eval.mate ?? 0
  const rw = clampRating(input.ratingWhite)
  const rb = clampRating(input.ratingBlack)
  const inc = Math.max(0, input.incrementMs ?? 0)
  const base = Math.max(0, input.baseMs ?? 0)
  const t = input.remainingMs
  const remW = t ? Math.max(0, t.w) : 0
  const remB = t ? Math.max(0, t.b) : 0
  const timeShareW = remW + remB > 0 ? remW / (remW + remB) : 0.5
  const moveNumber = Math.floor(input.ply / 2) + 1
  const expectedMovesLeft = Math.max(10, 40 - moveNumber / 2)
  const trouble = (rem: number) => (t ? (rem < 10_000 + 2 * inc ? 1 : 0) : 0)
  const mat = materialFromFen(input.fen)
  const phase = phaseFromNonPawn(mat.nonPawn)
  const ratingDiff = rw - rb
  return {
    wdlW,
    wdlD,
    wdlB,
    cpClamped: cp,
    mateFlag: mate !== 0 ? 1 : 0,
    mateDistance: mate,
    ratingWhite: rw,
    ratingBlack: rb,
    ratingDiff,
    logTimeW: Math.log1p(remW / 1000),
    logTimeB: Math.log1p(remB / 1000),
    timeShareW,
    incSec: inc / 1000,
    baseSec: base / 1000,
    sideToMove: input.sideToMove === 'w' ? 1 : 0,
    ply: input.ply,
    phase,
    materialDiff: mat.white - mat.black,
    inTimeTroubleW: trouble(remW),
    inTimeTroubleB: trouble(remB),
    secPerMoveW: remW / 1000 / expectedMovesLeft,
    secPerMoveB: remB / 1000 / expectedMovesLeft,
    cpXPhase: cp * phase,
    cpXTimeShare: cp * timeShareW,
    ratingDiffXTimeShare: ratingDiff * timeShareW,
  }
}

/** Features as a vector in the order `names` asks for (defaults to FEATURE_NAMES). */
export function buildFeatures(input: PredictionInput, names: readonly string[] = FEATURE_NAMES): number[] {
  const rec = extractFeatures(input) as Record<string, number>
  return names.map((n) => {
    const v = rec[n]
    if (v === undefined) throw new Error(`Unknown feature "${n}"`)
    return v
  })
}
