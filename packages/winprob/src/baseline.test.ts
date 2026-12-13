import { describe, expect, it } from 'vitest'
import {
  baselineOutcome,
  expectedPointsFor,
  fromEngineWdl,
  toWhitePov,
  winPercentFromCp,
  winPercentFromEval,
} from './baseline.js'

// Reference values computed independently (Python) from the Lichess formula.
describe('winPercentFromCp (Lichess curve)', () => {
  it.each([
    [0, 50],
    [100, 59.10259],
    [300, 75.11255],
    [-300, 24.88745],
    [1000, 97.544744],
    [-1000, 2.455256],
  ])('cp %d → %d', (cp, expected) => {
    expect(winPercentFromCp(cp)).toBeCloseTo(expected, 4)
  })

  it('clamps cp at ±1000', () => {
    expect(winPercentFromCp(5000)).toBe(winPercentFromCp(1000))
    expect(winPercentFromCp(-5000)).toBe(winPercentFromCp(-1000))
  })

  it('is symmetric', () => {
    for (const cp of [17, 150, 420, 999]) expect(winPercentFromCp(cp) + winPercentFromCp(-cp)).toBeCloseTo(100, 10)
  })

  it('is strictly increasing inside the clamp', () => {
    let prev = -Infinity
    for (let cp = -1000; cp <= 1000; cp += 25) {
      const v = winPercentFromCp(cp)
      expect(v).toBeGreaterThan(prev)
      prev = v
    }
  })

  it('maps mate to the cp ceiling (spec 05 acceptance 1)', () => {
    expect(winPercentFromEval({ mate: 3 })).toBe(winPercentFromCp(1000))
    expect(winPercentFromEval({ mate: -1 })).toBe(winPercentFromCp(-1000))
  })
})

describe('expectedPointsFor', () => {
  it('is the mover-POV win% / 100', () => {
    expect(expectedPointsFor({ cp: 100 }, 'w')).toBeCloseTo(0.5910259, 6)
    expect(expectedPointsFor({ cp: 100 }, 'b')).toBeCloseTo(0.4089741, 6)
  })
})

describe('fromEngineWdl', () => {
  it('converts per mille to probabilities', () => {
    expect(fromEngineWdl({ w: 500, d: 300, l: 200 })).toEqual({ w: 0.5, d: 0.3, b: 0.2 })
  })
  it('rejects missing or invalid WDL', () => {
    expect(fromEngineWdl(null)).toBeNull()
    expect(fromEngineWdl({ w: 0, d: 0, l: 0 })).toBeNull()
    expect(fromEngineWdl({ w: -1, d: 500, l: 501 })).toBeNull()
  })
})

describe('toWhitePov', () => {
  it('keeps White-to-move scores', () => {
    expect(toWhitePov({ cp: 35, wdl: { w: 100, d: 800, l: 100 } }, 'w')).toEqual({
      cp: 35,
      wdl: { w: 100, d: 800, l: 100 },
    })
  })
  it('flips Black-to-move scores and WDL', () => {
    expect(toWhitePov({ cp: 35, wdl: { w: 600, d: 300, l: 100 } }, 'b')).toEqual({
      cp: -35,
      wdl: { w: 100, d: 300, l: 600 },
    })
    expect(toWhitePov({ mate: 2 }, 'b')).toEqual({ mate: -2 })
  })
  it('treats "mate 0" as the side to move being mated', () => {
    expect(toWhitePov({ mate: 0 }, 'w')).toEqual({ mate: -1 })
    expect(toWhitePov({ mate: 0 }, 'b')).toEqual({ mate: 1 })
  })
})

describe('baselineOutcome (v1)', () => {
  it('without WDL has no draw share', () => {
    const o = baselineOutcome({ cp: 0 })
    expect(o).toEqual({ w: 0.5, d: 0, b: 0.5 })
  })
  it('uses the engine draw share and splits the rest by the curve', () => {
    const o = baselineOutcome({ cp: 300, wdl: { w: 400, d: 500, l: 100 } })
    expect(o.d).toBeCloseTo(0.5, 12)
    expect(o.w).toBeCloseTo(0.5 * 0.7511255, 6)
    expect(o.b).toBeCloseTo(0.5 * 0.2488745, 6)
    expect(o.w + o.d + o.b).toBeCloseTo(1, 12)
  })
})
