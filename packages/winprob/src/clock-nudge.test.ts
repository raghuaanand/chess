import { describe, expect, it } from 'vitest'
import { clockNudge } from './clock-nudge.js'

const even = { w: 0.4, d: 0.2, b: 0.4 }
const sum = (o: { w: number; d: number; b: number }) => o.w + o.d + o.b

describe('clockNudge (v1 heuristic)', () => {
  it('does nothing when neither side is short of time', () => {
    expect(clockNudge(even, { w: 60_000, b: 60_000 })).toEqual(even)
    // under 10 % but not under 30 s: no nudge
    expect(clockNudge(even, { w: 40_000, b: 600_000 })).toEqual(even)
    // under 30 s but not under 10 %: no nudge
    expect(clockNudge(even, { w: 20_000, b: 25_000 })).toEqual(even)
  })

  it('shifts 15 points at a ratio of ~0 and 5 points at 10 %', () => {
    const nearZero = clockNudge(even, { w: 1, b: 60_000 })
    expect(nearZero.w).toBeCloseTo(0.25, 3)
    expect(nearZero.b).toBeCloseTo(0.55, 3)
    const atEdge = clockNudge(even, { w: 5_999, b: 60_000 })
    expect(atEdge.w).toBeCloseTo(0.35, 3)
    expect(sum(atEdge)).toBeCloseTo(1, 12)
  })

  it('moves all of a flagged side’s win chance', () => {
    const o = clockNudge(even, { w: 60_000, b: 0 })
    expect(o).toEqual({ w: 0.8, d: 0.2, b: 0 })
  })

  it('takes from the draw share when the short side’s win chance is too small', () => {
    const o = clockNudge({ w: 0.02, d: 0.5, b: 0.48 }, { w: 100, b: 60_000 })
    expect(o.w).toBe(0)
    // ratio = 100/60000 → shift = 0.15 − 0.10·(ratio/0.1) = 0.1483333; 0.02 from White's win, rest from draw
    expect(o.d).toBeCloseTo(0.5 - (0.1483333 - 0.02), 6)
    expect(o.b).toBeCloseTo(0.48 + 0.1483333, 6)
    expect(sum(o)).toBeCloseTo(1, 12)
  })

  it('is monotonic: more time for White never lowers White’s win chance', () => {
    let prev = -Infinity
    for (let wMs = 0; wMs <= 120_000; wMs += 500) {
      const o = clockNudge(even, { w: wMs, b: 20_000 })
      expect(o.w).toBeGreaterThanOrEqual(prev - 1e-12)
      prev = o.w
    }
  })
})
