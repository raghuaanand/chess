import { describe, expect, it } from 'vitest'
import { toDisplayPercents, whiteScore } from './display.js'
import { canSeeEval, spectatorDelayPlies, type EvalGameContext } from './visibility.js'

describe('toDisplayPercents', () => {
  const total = (p: { w: number; d: number; b: number }) => p.w + p.d + p.b
  it('rounds with largest remainder to exactly 100', () => {
    expect(toDisplayPercents({ w: 1 / 3, d: 1 / 3, b: 1 / 3 })).toEqual({ w: 34, d: 33, b: 33 })
    expect(toDisplayPercents({ w: 0.545, d: 0.305, b: 0.15 })).toEqual({ w: 55, d: 30, b: 15 })
  })
  it('caps win chances to 1..99 unless a forced mate', () => {
    const p = toDisplayPercents({ w: 0.999, d: 0.001, b: 0 })
    expect(p).toEqual({ w: 99, d: 0, b: 1 })
    expect(total(p)).toBe(100)
    expect(toDisplayPercents({ w: 0.002, d: 0.6, b: 0.398 })).toEqual({ w: 1, d: 59, b: 40 })
    expect(toDisplayPercents({ w: 1, d: 0, b: 0 }, { forcedMate: true })).toEqual({ w: 100, d: 0, b: 0 })
  })
  it('sums to 100 over many inputs', () => {
    for (let i = 0; i <= 100; i++) {
      const w = i / 100
      const d = (1 - w) * 0.37
      expect(total(toDisplayPercents({ w, d, b: 1 - w - d }))).toBe(100)
    }
  })
  it('whiteScore = w + d/2', () => {
    expect(whiteScore({ w: 0.5, d: 0.3, b: 0.2 })).toBeCloseTo(0.65, 12)
  })
})

describe('canSeeEval (spec 05 firm rule)', () => {
  const g = (o: Partial<EvalGameContext>): EvalGameContext => ({
    kind: 'live',
    status: 'started',
    rated: true,
    bothPlayersOptedIn: false,
    ...o,
  })
  const player = { role: 'player' as const }
  const spectator = { role: 'spectator' as const }

  it('player, rated in progress: never (even if flags claim opt-in)', () => {
    expect(canSeeEval(player, g({}))).toBe(false)
    expect(canSeeEval(player, g({ bothPlayersOptedIn: true }))).toBe(false)
    expect(canSeeEval(player, g({ status: 'created' }))).toBe(false)
  })
  it('player, casual in progress: only if both opted in', () => {
    expect(canSeeEval(player, g({ rated: false }))).toBe(false)
    expect(canSeeEval(player, g({ rated: false, bothPlayersOptedIn: true }))).toBe(true)
  })
  it('player, finished game: yes', () => {
    expect(canSeeEval(player, g({ status: 'ended' }))).toBe(true)
    expect(canSeeEval(player, g({ status: 'aborted' }))).toBe(true)
  })
  it('player, practice: yes', () => {
    expect(canSeeEval(player, g({ kind: 'practice', rated: false }))).toBe(true)
  })
  it('spectator: yes for live games, n/a for practice', () => {
    expect(canSeeEval(spectator, g({}))).toBe(true)
    expect(canSeeEval(spectator, g({ rated: false }))).toBe(true)
    expect(canSeeEval(spectator, g({ status: 'ended' }))).toBe(true)
    expect(canSeeEval(spectator, g({ kind: 'practice' }))).toBe(false)
  })
  it('spectator delay: 1 ply for rated games in progress by default', () => {
    expect(spectatorDelayPlies(g({}))).toBe(1)
    expect(spectatorDelayPlies(g({}), { delayRated: false })).toBe(0)
    expect(spectatorDelayPlies(g({ rated: false }))).toBe(0)
    expect(spectatorDelayPlies(g({ status: 'ended' }))).toBe(0)
  })
})
