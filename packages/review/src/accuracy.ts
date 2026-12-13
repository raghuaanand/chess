/**
 * Accuracy — exact port of Lichess, verified 2026-12-13:
 * - lichess-org/lila modules/analyse/src/main/AccuracyPercent.scala (`fromWinPercents`, `gameAccuracy`)
 * - lichess-org/scalalib lila/src/main/scala/Maths.scala:
 *   `standardDeviation` uses the POPULATION variance (divide by n);
 *   `harmonicMean` = n / Σ 1/max(1, v)  (values below 1 count as 1);
 *   `weightedMean` = Σ v·w / Σ w (None when Σ w = 0).
 * Our one deviation (spec 06): forced moves are dropped from a colour's list but kept in the
 * win% series, so windows are unchanged. Pass them in `excludePlies`.
 */
import type { Colour } from './types.js'

export function moveAccuracy(winBefore: number, winAfter: number): number {
  if (winAfter >= winBefore) return 100
  const winDiff = winBefore - winAfter
  const raw = 103.1668100711649 * Math.exp(-0.04354415386753951 * winDiff) + -3.166924740191411
  return Math.min(100, Math.max(0, raw + 1)) // +1 "uncertainty bonus (due to imperfect analysis)"
}

export function populationStdDev(xs: readonly number[]): number {
  const mean = xs.reduce((a, b) => a + b, 0) / xs.length
  return Math.sqrt(xs.reduce((a, x) => a + (x - mean) ** 2, 0) / xs.length)
}

export function harmonicMean(xs: readonly number[]): number | null {
  if (xs.length === 0) return null
  return xs.length / xs.reduce((acc, v) => acc + 1 / Math.max(1, v), 0)
}

export function weightedMean(xs: ReadonlyArray<readonly [number, number]>): number | null {
  if (xs.length === 0) return null
  let sv = 0
  let sw = 0
  for (const [v, w] of xs) {
    sv += v * w
    sw += w
  }
  return sw !== 0 ? sv / sw : null
}

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v))

/** Scala `List.sliding(size)`: one window of the whole list when it is shorter than `size`. */
function sliding<T>(xs: readonly T[], size: number): T[][] {
  if (xs.length <= size) return [xs.slice()]
  const out: T[][] = []
  for (let i = 0; i + size <= xs.length; i++) out.push(xs.slice(i, i + size))
  return out
}

/**
 * Game accuracy per colour.
 * @param winPctWhite win% (0..100, White POV) of every position INCLUDING the initial one; null = no eval.
 * @param startColour colour to move in the initial position.
 * @param excludePlies plies (0-based move index) to leave out of the means (forced moves).
 */
export function gameAccuracy(
  winPctWhite: ReadonlyArray<number | null>,
  startColour: Colour,
  excludePlies: ReadonlySet<number> = new Set(),
): { w: number | null; b: number | null } {
  const n = winPctWhite.length
  if (n < 2) return { w: null, b: null }
  const windowSize = clamp(Math.floor((n - 1) / 10), 2, 8)
  const first = winPctWhite.slice(0, windowSize)
  const windows = [
    ...Array.from({ length: Math.max(0, Math.min(windowSize, n) - 2) }, () => first),
    ...sliding(winPctWhite, windowSize),
  ]
  const weights = windows.map((win) =>
    win.some((v) => v === null) ? null : clamp(populationStdDev(win as number[]), 0.5, 12),
  )
  const per: Record<Colour, Array<[number, number]>> = { w: [], b: [] }
  const pairs = Math.min(n - 1, weights.length)
  for (let i = 0; i < pairs; i++) {
    const colour: Colour = (i % 2 === 0) === (startColour === 'w') ? 'w' : 'b'
    const prev = winPctWhite[i]
    const next = winPctWhite[i + 1]
    const weight = weights[i]
    if (prev == null || next == null || weight == null) continue
    if (excludePlies.has(i)) continue
    const acc = colour === 'w' ? moveAccuracy(prev, next) : moveAccuracy(next, prev)
    per[colour].push([acc, weight])
  }
  const score = (xs: Array<[number, number]>): number | null => {
    const wm = weightedMean(xs)
    const hm = harmonicMean(xs.map(([a]) => a))
    return wm === null || hm === null ? null : (wm + hm) / 2
  }
  return { w: score(per.w), b: score(per.b) }
}
