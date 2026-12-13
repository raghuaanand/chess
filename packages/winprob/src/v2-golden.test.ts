import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { buildFeatures } from './features.js'
import { evaluateModel, loadModel } from './model.js'
import { predict } from './predict.js'
import type { Outcome, PredictionInput } from './types.js'

/**
 * Parity between tools/winprob-training (Python) and this runtime, for the shipped v2 model.
 * Golden rows: raw inputs from the held-out test split + the output the Python mirror computed.
 */
const model = loadModel(JSON.parse(readFileSync(new URL('../models/v2.json', import.meta.url), 'utf8')))
const golden = JSON.parse(readFileSync(new URL('../test/golden/v2.json', import.meta.url), 'utf8')) as {
  tolerance: number
  rows: { input: PredictionInput; expected: Outcome }[]
}

describe('v2 model', () => {
  it('is a real (non-placeholder) mlr model', () => {
    expect(model.placeholder).toBe(false)
    expect(model.type).toBe('mlr')
    expect(golden.rows.length).toBeGreaterThanOrEqual(2000)
  })

  it('matches the Python training pipeline on every golden row within 1e-6', () => {
    let worst = 0
    for (const { input, expected } of golden.rows) {
      const p = evaluateModel(model, buildFeatures(input, model.features))
      worst = Math.max(worst, Math.abs(p.w - expected.w), Math.abs(p.d - expected.d), Math.abs(p.b - expected.b))
    }
    expect(worst).toBeLessThan(golden.tolerance)
  })

  it('is monotonic in the engine evaluation (more cp → higher White win chance)', () => {
    const base = golden.rows[0]!.input
    let prev = -1
    for (const cp of [-600, -200, 0, 200, 600]) {
      const o = predict({ ...base, eval: { cp, wdl: null } }, { model })
      expect(o.w).toBeGreaterThan(prev)
      prev = o.w
    }
  })

  it('gives the side with far more time a better chance in an equal position', () => {
    const base = golden.rows[0]!.input
    const equal = { ...base, eval: { cp: 0, wdl: { w: 100, d: 800, l: 100 } }, baseMs: 180_000, incrementMs: 0 }
    const whiteAhead = predict({ ...equal, remainingMs: { w: 120_000, b: 5_000 } }, { model })
    const blackAhead = predict({ ...equal, remainingMs: { w: 5_000, b: 120_000 } }, { model })
    expect(whiteAhead.w).toBeGreaterThan(blackAhead.w)
    expect(blackAhead.b).toBeGreaterThan(whiteAhead.b)
  })
})

describe('embedded V2_MODEL', () => {
  it('is identical to models/v2.json', async () => {
    const { V2_MODEL } = await import('./models/v2.js')
    expect(V2_MODEL).toEqual(JSON.parse(readFileSync(new URL('../models/v2.json', import.meta.url), 'utf8')))
  })
})
