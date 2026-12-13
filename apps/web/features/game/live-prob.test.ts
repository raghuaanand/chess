import { describe, expect, it } from 'vitest'
import { STARTING_FEN } from '@chess/chess-core'
import { displayOutcome, liveOutcome } from './live-prob'
import type { EvalInfo } from './store'

const ev: EvalInfo = {
  ply: 2,
  features: { cp: 40, mate: null, wdl: { w: 120, d: 800, l: 80 }, depth: 14, sideToMove: 'w' },
  prob: { w: 0.4, d: 0.3, b: 0.3 },
  modelVersion: 'x',
}
const s = {
  initialFen: STARTING_FEN,
  white: { userId: 'a', username: 'a', rating: 1200, provisional: false },
  black: { userId: 'b', username: 'b', rating: 1200, provisional: false },
  timeControl: { kind: 'live' as const, baseMs: 180_000, incrementMs: 0 },
  category: 'blitz' as const,
  status: 'started' as const,
}

describe('liveOutcome', () => {
  it('recomputes with the current clocks; low time hurts the side that has it', () => {
    const even = liveOutcome(ev, s, ['e2e4', 'e7e5'], { w: 150_000, b: 150_000 })
    const whiteLow = liveOutcome(ev, s, ['e2e4', 'e7e5'], { w: 3_000, b: 150_000 })
    expect(even.w + even.d + even.b).toBeCloseTo(1, 6)
    expect(whiteLow.w).toBeLessThan(even.w)
  })
  it('uses the server numbers when the game is not running', () => {
    expect(liveOutcome(ev, { ...s, status: 'ended' }, ['e2e4', 'e7e5'], { w: 1, b: 1 })).toBe(ev.prob)
    expect(liveOutcome(ev, s, ['e2e4', 'e7e5'], null)).toBe(ev.prob)
  })
  it('display percents sum to 100', () => {
    const d = displayOutcome({ w: 0.623, d: 0.211, b: 0.166 }, null)
    expect(d.pct.w + d.pct.d + d.pct.b).toBe(100)
    expect(d.whiteBar).toBeCloseTo(0.7285, 4)
  })
})
