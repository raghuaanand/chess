import { describe, expect, it } from 'vitest'
import { winPercentFromCp } from '@chess/winprob'
import { gameAccuracy, harmonicMean, moveAccuracy, populationStdDev, weightedMean } from './accuracy.js'

// Reference values from an independent Python port of lila AccuracyPercent.scala + scalalib Maths.scala.
describe('moveAccuracy (Lichess)', () => {
  it('matches reference values', () => {
    expect(moveAccuracy(60, 50)).toBeCloseTo(64.57982845372067, 9)
    expect(moveAccuracy(80, 20)).toBeCloseTo(5.399328234910814, 9)
    expect(moveAccuracy(50, 50)).toBe(100)
    expect(moveAccuracy(40, 70)).toBe(100)
    expect(moveAccuracy(90, 0)).toBe(0) // clamped
  })
})

describe('Maths helpers (scalalib)', () => {
  it('population standard deviation', () => {
    expect(populationStdDev([2, 4, 4, 4, 5, 5, 7, 9])).toBe(2)
  })
  it('harmonic mean floors values at 1', () => {
    expect(harmonicMean([0, 100])).toBeCloseTo(2 / (1 + 0.01), 12)
    expect(harmonicMean([])).toBeNull()
  })
  it('weighted mean', () => {
    expect(weightedMean([[10, 1], [20, 3]])).toBe(17.5)
    expect(weightedMean([[10, 0]])).toBeNull()
  })
})

describe('gameAccuracy (Lichess)', () => {
  const wp = (cps: number[]) => cps.map(winPercentFromCp)
  it('matches reference game 1 (15 positions)', () => {
    const g = gameAccuracy(wp([20, 30, 25, -40, -35, -300, -280, -290, 150, 140, 160, 155, 900, 880, 1000]), 'w')
    expect(g.w).toBeCloseTo(65.90009810891235, 9)
    expect(g.b).toBeCloseTo(37.55563249413597, 9)
  })
  it('matches reference game 2 (24 positions, window 2)', () => {
    const cps = [0, 10, -5, 15, -200, -190, -210, -205, -600, -650, -640, -700, ...Array(12).fill(-1000)]
    const g = gameAccuracy(wp(cps), 'w')
    expect(g.w).toBeCloseTo(98.84944478901917, 9)
    expect(g.b).toBeCloseTo(99.98467737936552, 9)
  })
  it('handles Black to move first', () => {
    const g = gameAccuracy(wp([0, 50, 40, 30, 35, -20, -25]), 'b')
    expect(g.w).toBeCloseTo(98.63530522691875, 9)
    expect(g.b).toBeCloseTo(92.84530491847151, 9)
  })
  it('skips moves next to a missing eval', () => {
    const series = wp([20, 30, 25, -40, -35, -300, -280, -290, 150, 140, 160, 155, 900, 880, 1000]) as (number | null)[]
    series[3] = null
    const g = gameAccuracy(series, 'w')
    expect(g.w).not.toBeNull()
    expect(g.b).not.toBeNull()
  })
  it('excludes forced moves from the means (our deviation), windows unchanged', () => {
    const series = wp([20, 30, 25, -40, -35, -300, -280, -290, 150, 140, 160, 155, 900, 880, 1000])
    const lichess = gameAccuracy(series, 'w')
    const ours = gameAccuracy(series, 'w', new Set([2])) // White's 2nd move was forced
    expect(ours.b).toBeCloseTo(lichess.b!, 12) // Black untouched
    expect(ours.w).not.toBeCloseTo(lichess.w!, 3)
  })
  it('returns nulls for fewer than 2 positions', () => {
    expect(gameAccuracy([50], 'w')).toEqual({ w: null, b: null })
  })
})
