import type { Outcome } from './types.js'

/**
 * v1 clock adjustment. HEURISTIC — replaced by the trained v2 model (spec 05, "Version 1" step 4).
 *
 * If one side has under 10 % of the opponent's time AND under 30 s, move 5–15 points of
 * probability from that side's win chance to the opponent's win chance (15 when the ratio is 0,
 * falling linearly to 5 at a ratio of 10 %). If that side's clock is at 0, all its win chance moves.
 * If its win chance is too small to cover the shift, the remainder comes out of the draw share.
 *
 * Monotonic: with everything else fixed, more time for White never lowers White's win chance.
 */
export const NUDGE = {
  ratioBelow: 0.1,
  absoluteBelowMs: 30_000,
  minShift: 0.05,
  maxShift: 0.15,
} as const

export function clockNudge(o: Outcome, remainingMs: { w: number; b: number }): Outcome {
  const short = shortSide(remainingMs)
  if (!short) return o
  const mine = short === 'w' ? remainingMs.w : remainingMs.b
  const theirs = short === 'w' ? remainingMs.b : remainingMs.w
  // Flagged: all of its win chance goes. (Whether the result is a loss or a draw depends on
  // the opponent's mating material, which the server decides; we only move the win share.)
  if (mine <= 0) return transfer(o, short, short === 'w' ? o.w : o.b)
  const ratio = mine / theirs
  const shift = NUDGE.maxShift - (NUDGE.maxShift - NUDGE.minShift) * (ratio / NUDGE.ratioBelow)
  return transfer(o, short, shift)
}

function shortSide(t: { w: number; b: number }): 'w' | 'b' | null {
  const check = (mine: number, theirs: number) =>
    theirs > 0 && mine < NUDGE.absoluteBelowMs && mine / theirs < NUDGE.ratioBelow
  if (check(t.w, t.b)) return 'w'
  if (check(t.b, t.w)) return 'b'
  return null
}

/** Moves `amount` from `from`'s win chance (then from the draw share) to the opponent's win chance. */
function transfer(o: Outcome, from: 'w' | 'b', amount: number): Outcome {
  const out = { ...o }
  const own = from === 'w' ? out.w : out.b
  const fromOwn = Math.min(own, amount)
  const fromDraw = Math.min(out.d, amount - fromOwn)
  if (from === 'w') {
    out.w -= fromOwn
    out.b += fromOwn + fromDraw
  } else {
    out.b -= fromOwn
    out.w += fromOwn + fromDraw
  }
  out.d -= fromDraw
  return out
}
