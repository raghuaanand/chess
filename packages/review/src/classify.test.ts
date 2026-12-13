import { describe, expect, it } from 'vitest'
import { classifyByLoss, classifyMove, isBrilliant, isGreat, isMiss } from './classify.js'
import { DEFAULT_THRESHOLDS } from './thresholds.js'
import type { MoveContext } from './types.js'

const ctx = (o: Partial<MoveContext>): MoveContext => ({
  ply: 30,
  mover: 'w',
  epBefore: 0.55,
  epAfter: 0.55,
  loss: 0,
  isBest: false,
  pv2Ep: 0.54,
  epBeforeOpponentMove: 0.55,
  inBook: false,
  isForced: false,
  isRecapture: false,
  sacrificePoints: 0,
  startedFromCustomFen: false,
  ...o,
})
const withLoss = (loss: number, o: Partial<MoveContext> = {}) =>
  ctx({ loss, epAfter: 0.55 - loss, ...o })

describe('classifyByLoss — band edges (spec 06)', () => {
  it.each([
    [0.0, 'excellent'],
    [0.02, 'excellent'],
    [0.0201, 'good'],
    [0.05, 'good'],
    [0.0501, 'inaccuracy'],
    [0.1, 'inaccuracy'],
    [0.1001, 'mistake'],
    [0.2, 'mistake'],
    [0.2001, 'blunder'],
  ])('loss %d → %s', (loss, cls) => {
    expect(classifyByLoss(loss)).toBe(cls)
  })
})

describe('classifyMove', () => {
  it('spec 06 acceptance 1', () => {
    expect(classifyMove(withLoss(0.07))).toBe('inaccuracy')
    expect(classifyMove(withLoss(0.15))).toBe('mistake')
    expect(classifyMove(withLoss(0.25))).toBe('blunder')
    expect(classifyMove(withLoss(0.01))).toBe('excellent') // not the top move
  })
  it('top move (or within rounding) is Best', () => {
    expect(classifyMove(ctx({ isBest: true }))).toBe('best')
    expect(classifyMove(withLoss(0.004))).toBe('best')
  })
  it('forced moves are Forced (spec 06 acceptance 3)', () => {
    expect(classifyMove(withLoss(0.3, { isForced: true }))).toBe('forced')
  })
  it('Book: in book, before ply 20, not from a custom FEN', () => {
    expect(classifyMove(ctx({ ply: 5, inBook: true }))).toBe('book')
    expect(classifyMove(ctx({ ply: 20, inBook: true, isBest: true }))).toBe('best')
    expect(classifyMove(ctx({ ply: 5, inBook: true, startedFromCustomFen: true, isBest: true }))).toBe('best')
  })
  it('decided positions are at worst Good (spec 06 acceptance 4)', () => {
    // (pv2Ep close to epBefore so the move is not an "only move" Great)
    expect(classifyMove(ctx({ epBefore: 0.99, epAfter: 0.985, loss: 0.005, pv2Ep: 0.985 }))).toBe('best') // within rounding
    expect(classifyMove(ctx({ epBefore: 0.999, epAfter: 0.98, loss: 0.019, pv2Ep: 0.98 }))).toBe('excellent')
    // With tight bands the same loss would be a Blunder; the cap makes it Good.
    const t = { ...DEFAULT_THRESHOLDS, excellent: 0.001, good: 0.002, inaccuracy: 0.003, mistake: 0.004 }
    expect(classifyMove(ctx({ epBefore: 0.995, epAfter: 0.985, loss: 0.01, pv2Ep: 0.99 }), t)).toBe('good')
    // …but not when the position after is no longer decided.
    expect(classifyMove(ctx({ epBefore: 0.995, epAfter: 0.97, loss: 0.025, pv2Ep: 0.99 }), t)).toBe('blunder')
  })
})

describe('Brilliant', () => {
  const sac = ctx({ isBest: true, loss: 0, sacrificePoints: 3, epBefore: 0.6, epAfter: 0.6 })
  it('a sound sacrifice that is best is Brilliant', () => {
    expect(isBrilliant(sac)).toBe(true)
    expect(classifyMove(sac)).toBe('brilliant')
  })
  it('not when it loses too much, is a pawn-sized sac, is a recapture/forced, or was already winning', () => {
    expect(isBrilliant({ ...sac, loss: 0.03 })).toBe(false)
    expect(isBrilliant({ ...sac, sacrificePoints: 1 })).toBe(false)
    expect(isBrilliant({ ...sac, isRecapture: true })).toBe(false)
    expect(isBrilliant({ ...sac, isForced: true })).toBe(false)
    expect(isBrilliant({ ...sac, epBefore: 0.97 })).toBe(false)
    expect(isBrilliant({ ...sac, epAfter: 0.45 })).toBe(false)
  })
})

describe('Great', () => {
  it('only good move: second best is ≥ 0.10 EP worse', () => {
    const m = ctx({ isBest: true, epBefore: 0.6, epAfter: 0.6, pv2Ep: 0.49 })
    expect(isGreat(m)).toBe(true)
    expect(classifyMove(m)).toBe('great')
  })
  it('not when alternatives were nearly as good, or no MultiPV', () => {
    expect(isGreat(ctx({ isBest: true, epBefore: 0.6, epAfter: 0.6, pv2Ep: 0.55 }))).toBe(false)
    expect(isGreat(ctx({ isBest: true, epBefore: 0.6, epAfter: 0.6, pv2Ep: null }))).toBe(false)
  })
  it('turning a losing position into a level one', () => {
    expect(isGreat(ctx({ epBefore: 0.35, epAfter: 0.52, loss: 0, pv2Ep: 0.34 }))).toBe(true)
  })
})

describe('Miss', () => {
  it('failing to punish a mistake is a Miss instead of a Mistake', () => {
    const m = ctx({ epBeforeOpponentMove: 0.5, epBefore: 0.85, epAfter: 0.7, loss: 0.15 })
    expect(isMiss(m)).toBe(true)
    expect(classifyMove(m)).toBe('miss')
  })
  it('stays a Blunder above 0.20, and needs a real chance', () => {
    expect(classifyMove(ctx({ epBeforeOpponentMove: 0.5, epBefore: 0.85, epAfter: 0.6, loss: 0.25 }))).toBe('blunder')
    expect(isMiss(ctx({ epBeforeOpponentMove: 0.65, epBefore: 0.85, epAfter: 0.7, loss: 0.15 }))).toBe(false)
    expect(isMiss(ctx({ epBeforeOpponentMove: 0.5, epBefore: 0.75, epAfter: 0.6, loss: 0.15 }))).toBe(false)
    expect(isMiss(ctx({ epBeforeOpponentMove: null, epBefore: 0.85, epAfter: 0.7, loss: 0.15 }))).toBe(false)
  })
})
