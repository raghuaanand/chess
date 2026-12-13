import type { Outcome } from './types.js'

/** Share of the eval bar filled for White: White's win chance plus half the draw chance. */
export function whiteScore(o: Outcome): number {
  return o.w + o.d / 2
}

export interface DisplayPercents {
  w: number
  d: number
  b: number
}

/**
 * Whole-number percents that always sum to 100 (largest-remainder rounding).
 * Win chances are capped to 1–99 unless `forcedMate` is set, so the UI never shows a
 * false certainty for a human game.
 */
export function toDisplayPercents(o: Outcome, opts: { forcedMate?: boolean } = {}): DisplayPercents {
  const raw = [o.w * 100, o.d * 100, o.b * 100]
  const floors = raw.map(Math.floor)
  let left = 100 - floors.reduce((a, b) => a + b, 0)
  const order = raw
    .map((v, i) => ({ i, frac: v - Math.floor(v) }))
    .sort((a, b) => b.frac - a.frac || a.i - b.i)
  for (const { i } of order) {
    if (left <= 0) break
    floors[i]! += 1
    left -= 1
  }
  const out = { w: floors[0]!, d: floors[1]!, b: floors[2]! }
  if (!opts.forcedMate) {
    capWin(out, 'w', 'b')
    capWin(out, 'b', 'w')
  }
  return out
}

/** Keeps `side`'s win percent within 1..99, moving the difference to/from the other parts. */
function capWin(p: DisplayPercents, side: 'w' | 'b', other: 'w' | 'b'): void {
  if (p[side] < 1) {
    // Take 1 point from the largest of draw / other side.
    const from = p.d >= p[other] ? 'd' : other
    p[from] -= 1 - p[side]
    p[side] = 1
  } else if (p[side] > 99) {
    const excess = p[side] - 99
    p[side] = 99
    // Give it to the other side if it is below 1, else to the draw.
    if (p[other] < 1) p[other] += excess
    else p.d += excess
  }
}
