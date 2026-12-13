import type { Classification, Colour, KeyMoment, KeyMomentLabel } from './types.js'

export const KEY_MOMENTS = { minSwing: 0.15, minGapPlies: 4, max: 6 } as const

interface MoveInfo {
  colour: Colour
  classification: Classification | null
  epBefore: number | null
  epAfter: number | null
}

/**
 * Key moments (spec 06): the plies with the biggest swing in White's expected points (≥ 0.15),
 * at least 4 plies apart, up to 6, plus the move that decided the game. Sorted by ply.
 * @param whiteEp White's expected points per position (moves + 1 entries).
 */
export function keyMoments(
  whiteEp: ReadonlyArray<number | null>,
  moves: readonly MoveInfo[],
  result?: '1-0' | '0-1' | '1/2-1/2' | '*',
): KeyMoment[] {
  const swings = moves.map((_, i) => {
    const a = whiteEp[i]
    const b = whiteEp[i + 1]
    return a == null || b == null ? 0 : b - a
  })
  const decisivePly = decisiveMove(whiteEp, result)
  const order = swings
    .map((s, ply) => ({ ply, abs: Math.abs(s) }))
    .filter((x) => x.abs >= KEY_MOMENTS.minSwing)
    .sort((x, y) => y.abs - x.abs || x.ply - y.ply)
  const picked: number[] = []
  if (decisivePly !== null) picked.push(decisivePly)
  for (const { ply } of order) {
    if (picked.length >= KEY_MOMENTS.max) break
    if (picked.every((p) => Math.abs(p - ply) >= KEY_MOMENTS.minGapPlies)) picked.push(ply)
  }
  return picked
    .sort((a, b) => a - b)
    .map((ply) => ({
      ply,
      label: labelFor(moves[ply]!),
      swing: swings[ply] ?? 0,
      decisive: ply === decisivePly,
    }))
}

/** Last move after which the eventual winner's EP crossed above 0.5 and stayed there. */
function decisiveMove(whiteEp: ReadonlyArray<number | null>, result?: string): number | null {
  if (result !== '1-0' && result !== '0-1') return null
  const forWinner = (v: number | null) => (v == null ? null : result === '1-0' ? v : 1 - v)
  let last: number | null = null
  for (let i = 0; i + 1 < whiteEp.length; i++) {
    const a = forWinner(whiteEp[i] ?? null)
    const b = forWinner(whiteEp[i + 1] ?? null)
    if (a !== null && b !== null && a <= 0.5 && b > 0.5) last = i
  }
  return last
}

function labelFor(m: MoveInfo): KeyMomentLabel {
  if (m.classification === 'brilliant') return 'brilliant'
  if (m.classification === 'miss') return 'missed-win'
  if (m.epBefore !== null && m.epAfter !== null && m.epBefore >= 0.8 && m.epAfter < 0.6) return 'missed-win'
  if (m.classification === 'blunder') return 'blunder'
  return 'turning-point'
}
