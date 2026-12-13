import { describe, expect, it } from 'vitest'
import { Fen, TimeControl, Uci, Username } from './common.js'
import { rest } from './index.js'

describe('Username (spec 01)', () => {
  it.each(['abc', 'Magnus', 'a_b-c', '9lives', 'x'.repeat(20)])('accepts %s', (u) => {
    expect(Username.safeParse(u).success).toBe(true)
  })
  it.each(['ab', 'x'.repeat(21), '_abc', '-abc', 'a b', 'ADMIN', 'support', 'ñandu'])('rejects %s', (u) => {
    expect(Username.safeParse(u).success).toBe(false)
  })
})

describe('Uci', () => {
  it.each(['e2e4', 'e7e8q', 'a7a8n', 'h1h8'])('accepts %s', (m) => expect(Uci.safeParse(m).success).toBe(true))
  it.each(['e2e9', 'e7e8k', 'E2E4', 'e2-e4', 'O-O', ''])('rejects %s', (m) => expect(Uci.safeParse(m).success).toBe(false))
})

describe('Fen shape', () => {
  it('accepts the start position and en passant squares', () => {
    expect(Fen.safeParse('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1').success).toBe(true)
    expect(Fen.safeParse('rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq e6 0 2').success).toBe(true)
    expect(Fen.safeParse('8/8/8/8/8/8/8/K6k b - - 99 120').success).toBe(true)
  })
  it('rejects malformed FEN', () => {
    expect(Fen.safeParse('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP w KQkq - 0 1').success).toBe(false)
    expect(Fen.safeParse('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR x KQkq - 0 1').success).toBe(false)
    expect(Fen.safeParse('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq e4 0 1').success).toBe(false)
  })
})

describe('TimeControl', () => {
  it('accepts live and daily shapes', () => {
    expect(TimeControl.parse({ kind: 'live', baseMs: 60_000, incrementMs: 0 })).toEqual({
      kind: 'live',
      baseMs: 60_000,
      incrementMs: 0,
    })
    expect(TimeControl.safeParse({ kind: 'daily', daysPerMove: 3 }).success).toBe(true)
  })
  it('rejects out-of-range and mixed shapes', () => {
    expect(TimeControl.safeParse({ kind: 'live', baseMs: 60_000, incrementMs: 61_000 }).success).toBe(false)
    expect(TimeControl.safeParse({ kind: 'live', baseMs: 181 * 60_000, incrementMs: 0 }).success).toBe(false)
    expect(TimeControl.safeParse({ kind: 'daily', daysPerMove: 15 }).success).toBe(false)
    expect(TimeControl.safeParse({ kind: 'live', baseMs: 60_000.5, incrementMs: 0 }).success).toBe(false)
    expect(TimeControl.safeParse({ kind: 'daily', baseMs: 60_000, incrementMs: 0 }).success).toBe(false)
  })
})

describe('REST', () => {
  it('practice create: replay needs a real game', () => {
    const base = { colour: 'w', level: 5, start: { type: 'fen', fen: '8/8/8/8/8/8/8/K6k w - - 0 1' } }
    expect(rest.PracticeCreateRequest.safeParse({ ...base, mode: 'free' }).success).toBe(true)
    expect(rest.PracticeCreateRequest.safeParse({ ...base, mode: 'replay' }).success).toBe(false)
    expect(
      rest.PracticeCreateRequest.safeParse({
        ...base,
        mode: 'replay',
        start: { type: 'library', libraryGameId: 'lg1', ply: 0 },
      }).success,
    ).toBe(true)
  })
  it('onboarding level is one of four', () => {
    expect(rest.OnboardingLevelRequest.safeParse({ level: 'intermediate' }).success).toBe(true)
    expect(rest.OnboardingLevelRequest.safeParse({ level: 'grandmaster' }).success).toBe(false)
  })
  it('search query trims and bounds', () => {
    expect(rest.SearchUsersQuery.parse({ q: '  mag ' })).toEqual({ q: 'mag' })
    expect(rest.SearchUsersQuery.safeParse({ q: '   ' }).success).toBe(false)
  })
})
