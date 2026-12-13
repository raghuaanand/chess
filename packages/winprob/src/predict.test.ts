import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { extractFeatures, materialFromFen, phaseFromNonPawn, FEATURE_NAMES, buildFeatures } from './features.js'
import { loadModel, evaluateModel, interpolate, ModelError } from './model.js'
import { PLACEHOLDER_MODEL } from './models/placeholder.js'
import { predict, V1_VERSION, MATE_FLOOR } from './predict.js'
import type { PredictionInput } from './types.js'

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'

const base: PredictionInput = {
  eval: { cp: 0 },
  fen: START,
  ply: 0,
  sideToMove: 'w',
  ratingWhite: 1500,
  ratingBlack: 1500,
  remainingMs: { w: 60_000, b: 60_000 },
  baseMs: 60_000,
  incrementMs: 0,
  category: 'bullet',
}
const sum = (o: { w: number; d: number; b: number }) => o.w + o.d + o.b

describe('features', () => {
  it('counts material and phase', () => {
    expect(materialFromFen(START)).toEqual({ white: 39, black: 39, nonPawn: 62 })
    expect(phaseFromNonPawn(62)).toBe(0)
    expect(phaseFromNonPawn(0)).toBe(1)
    expect(materialFromFen('8/8/8/4k3/8/8/4P3/4K3 w - - 0 1')).toEqual({ white: 1, black: 0, nonPawn: 0 })
  })

  it('extracts the documented features', () => {
    const f = extractFeatures({ ...base, ratingWhite: 300, ratingBlack: 3000, remainingMs: { w: 5_000, b: 60_000 } })
    expect(f.ratingWhite).toBe(400) // clamped
    expect(f.ratingBlack).toBe(2800)
    expect(f.ratingDiff).toBe(-2400)
    expect(f.timeShareW).toBeCloseTo(5 / 65, 12)
    expect(f.logTimeW).toBeCloseTo(Math.log1p(5), 12)
    expect(f.inTimeTroubleW).toBe(1)
    expect(f.inTimeTroubleB).toBe(0)
    expect(f.secPerMoveW).toBeCloseTo(5 / 39.5, 12) // move 1 → max(10, 40 − 0.5)
    expect(f.sideToMove).toBe(1)
    expect(f.wdlW).toBe(0.5) // no WDL → curve, no draw
    expect(f.wdlD).toBe(0)
  })

  it('builds vectors in the requested order and rejects unknown names', () => {
    expect(buildFeatures(base, ['ply', 'cpClamped'])).toEqual([0, 0])
    expect(buildFeatures(base)).toHaveLength(FEATURE_NAMES.length)
    expect(() => buildFeatures(base, ['nope'])).toThrow(/Unknown feature/)
  })
})

describe('model runtime', () => {
  it('placeholder JSON file matches the TS constant', () => {
    const json = JSON.parse(readFileSync(new URL('../models/placeholder.json', import.meta.url), 'utf8'))
    expect(json).toEqual(PLACEHOLDER_MODEL)
    expect(loadModel(json).placeholder).toBe(true)
  })

  it('evaluates the logistic model exactly', () => {
    // logits [0, -1, 0] → softmax (reference computed in Python)
    const o = evaluateModel(PLACEHOLDER_MODEL, [0, 0, 0.5, 0])
    expect(o.w).toBeCloseTo(0.4223187982515182, 12)
    expect(o.d).toBeCloseTo(0.15536240349696362, 12)
    const o2 = evaluateModel(PLACEHOLDER_MODEL, [200, 0.3, 0.7, 100])
    expect(o2.w).toBeCloseTo(0.7652076536628707, 12)
    expect(o2.d).toBeCloseTo(0.1819498754791079, 12)
    expect(o2.b).toBeCloseTo(0.05284247085802141, 12)
  })

  it('applies temperature and isotonic calibration', () => {
    const t = evaluateModel({ ...PLACEHOLDER_MODEL, calibration: { type: 'temperature', T: 2 } }, [200, 0.3, 0.7, 100])
    const raw = evaluateModel(PLACEHOLDER_MODEL, [200, 0.3, 0.7, 100])
    expect(t.w).toBeLessThan(raw.w) // softer
    expect(sum(t)).toBeCloseTo(1, 12)
    const ident = { x: [0, 1], y: [0, 1] }
    const iso = evaluateModel(
      { ...PLACEHOLDER_MODEL, calibration: { type: 'isotonic', perClass: [ident, ident, ident] } },
      [200, 0.3, 0.7, 100],
    )
    expect(iso.w).toBeCloseTo(raw.w, 12)
    expect(interpolate({ x: [0, 0.5, 1], y: [0, 0.2, 1] }, 0.75)).toBeCloseTo(0.6, 12)
    expect(interpolate({ x: [0.1, 0.9], y: [0.3, 0.7] }, 0)).toBe(0.3)
  })

  it('rejects malformed models', () => {
    expect(() => loadModel({})).toThrow(ModelError)
    expect(() => loadModel({ ...PLACEHOLDER_MODEL, features: ['bogus'] })).toThrow(/unknown feature/)
    expect(() => loadModel({ ...PLACEHOLDER_MODEL, coef: [[1], [1], [1]] })).toThrow(/coef/)
    expect(() => loadModel({ ...PLACEHOLDER_MODEL, type: 'gbdt' })).toThrow(/unsupported model type/)
  })
})

describe('predict', () => {
  it('uses v1 without a model, and for daily or untimed games', () => {
    expect(predict(base).modelVersion).toBe(V1_VERSION)
    const daily = predict({ ...base, category: 'daily', remainingMs: null }, { model: PLACEHOLDER_MODEL })
    expect(daily.modelVersion).toBe(V1_VERSION)
    expect(daily.w).toBeCloseTo(0.5, 12)
  })

  it('v1 at cp 0 equal clocks is 50/50', () => {
    const p = predict(base)
    expect(p.w).toBeCloseTo(0.5, 12)
    expect(p.b).toBeCloseTo(0.5, 12)
  })

  it('uses the model when given one', () => {
    const p = predict(base, { model: PLACEHOLDER_MODEL })
    expect(p.modelVersion).toBe('winprob-placeholder@2026-12-13')
    expect(sum(p)).toBeCloseTo(1, 12)
  })

  it('always returns probabilities that sum to 1', () => {
    for (const cp of [-2000, -300, 0, 45, 999])
      for (const w of [0, 3_000, 60_000])
        for (const model of [undefined, PLACEHOLDER_MODEL]) {
          const p = predict({ ...base, eval: { cp }, remainingMs: { w, b: 30_000 } }, { model })
          expect(sum(p)).toBeCloseTo(1, 12)
          for (const v of [p.w, p.d, p.b]) expect(v).toBeGreaterThanOrEqual(0)
        }
  })

  it('is monotonic in eval (v1 and model)', () => {
    for (const model of [undefined, PLACEHOLDER_MODEL]) {
      let prev = -Infinity
      for (let cp = -1200; cp <= 1200; cp += 50) {
        const p = predict({ ...base, eval: { cp } }, { model })
        expect(p.w).toBeGreaterThanOrEqual(prev - 1e-12)
        prev = p.w
      }
    }
  })

  it('is monotonic in White’s time (v1 and model)', () => {
    for (const model of [undefined, PLACEHOLDER_MODEL]) {
      let prev = -Infinity
      for (let w = 0; w <= 120_000; w += 1_000) {
        const p = predict({ ...base, remainingMs: { w, b: 20_000 } }, { model })
        expect(p.w).toBeGreaterThanOrEqual(prev - 1e-12)
        prev = p.w
      }
    }
  })

  it('spec 05 acceptance 4 shape: 5 s vs 60 s in 1|0 favours the side with more time', () => {
    for (const model of [undefined, PLACEHOLDER_MODEL]) {
      const p = predict({ ...base, remainingMs: { w: 5_000, b: 60_000 } }, { model })
      expect(p.b).toBeGreaterThan(p.w)
    }
  })

  it('v2 guard: a found mate is ≥ MATE_FLOOR unless the mating side is nearly out of time', () => {
    const mate = predict({ ...base, eval: { mate: 4 } }, { model: PLACEHOLDER_MODEL })
    expect(mate.w).toBeGreaterThanOrEqual(MATE_FLOOR)
    // A mate the model under-rates is lifted to exactly the floor.
    const weak = predict(
      { ...base, eval: { mate: 4 }, ratingWhite: 400, ratingBlack: 2800 },
      { model: PLACEHOLDER_MODEL },
    )
    expect(weak.w).toBeCloseTo(MATE_FLOOR, 12)
    // Under MATE_CLOCK_GUARD_MS the guard is skipped: the result is the model's own output.
    const lowInput = { ...base, eval: { mate: 4 }, remainingMs: { w: 2_000, b: 60_000 } }
    const lowClock = predict(lowInput, { model: PLACEHOLDER_MODEL })
    const raw = evaluateModel(PLACEHOLDER_MODEL, buildFeatures(lowInput, PLACEHOLDER_MODEL.features))
    expect(lowClock.w).toBeCloseTo(raw.w / (raw.w + raw.d + raw.b), 12)
  })
})
