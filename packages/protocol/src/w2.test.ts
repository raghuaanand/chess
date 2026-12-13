import { describe, expect, it } from 'vitest'
import { ChallengeCreate, ChallengeView } from './challenge.js'
import { PlayerInfo } from './common.js'
import { PracticeJoinAck } from './practice.js'
import { ReviewBody } from './review.js'

const tc = { kind: 'live' as const, baseMs: 180_000, incrementMs: 2_000 }

describe('challenge eval opt-in (spec 05)', () => {
  it('is allowed in casual challenges', () => {
    expect(ChallengeCreate.safeParse({ toUserId: 'u2', timeControl: tc, colour: 'random', rated: false, evalOptIn: true }).success).toBe(true)
  })
  it('is refused in rated challenges', () => {
    const r = ChallengeCreate.safeParse({ toUserId: 'u2', timeControl: tc, colour: 'random', rated: true, evalOptIn: true })
    expect(r.success).toBe(false)
  })
  it('is optional and carried in the view', () => {
    expect(ChallengeCreate.safeParse({ toUserId: 'u2', timeControl: tc, colour: 'w', rated: true }).success).toBe(true)
    const view = {
      challengeId: 'c1',
      from: { userId: 'u1', username: 'alice', rating: 800, provisional: true, rd: 350 },
      toUserId: 'u2',
      timeControl: tc,
      colour: 'random',
      rated: false,
      evalOptIn: true,
      status: 'pending',
      createdAt: 1,
      expiresAt: 2,
    }
    expect(ChallengeView.parse(view).evalOptIn).toBe(true)
  })
})

describe('PlayerInfo rd', () => {
  it('is optional', () => {
    expect(PlayerInfo.safeParse({ userId: 'u', username: 'bob', rating: 1200, provisional: false }).success).toBe(true)
    expect(PlayerInfo.safeParse({ userId: 'u', username: 'bob', rating: 1200, provisional: false, rd: -1 }).success).toBe(false)
  })
})

describe('ReviewBody mirrors the stored review', () => {
  const zero = { book: 0, brilliant: 0, great: 0, best: 0, excellent: 0, good: 0, inaccuracy: 0, mistake: 0, miss: 0, blunder: 0, forced: 0 }
  it('parses a stored review', () => {
    const body = {
      gameId: 'g1',
      engineVersion: 'Stockfish 19',
      depth: 18,
      multipv: 3,
      thresholdsVersion: 1,
      moves: [
        {
          ply: 0,
          colour: 'w',
          uci: 'e2e4',
          san: 'e4',
          fenBefore: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
          classification: 'book',
          epLoss: 0,
          epBefore: 0.52,
          epAfter: 0.53,
          accuracy: 100,
          best: { uci: 'e2e4', san: 'e4', line: ['e4', 'e5'] },
          evalAfter: { cp: 30, mate: null },
          lines: [{ uci: 'e2e4', pv: ['e2e4', 'e7e5'], cp: 30, mate: null }],
        },
      ],
      accuracy: { w: null, b: null },
      tooShort: true,
      counts: { w: { ...zero, book: 1 }, b: zero },
      keyMoments: [{ ply: 0, label: 'turning-point', swing: 0.1, decisive: false }],
      graph: [0.52, 0.53],
      opening: { eco: 'B00', name: "King's Pawn Game" },
      createdAt: new Date(0).toISOString(),
    }
    expect(ReviewBody.safeParse(body).success).toBe(true)
  })
})

describe('PracticeJoinAck extras', () => {
  it('accepts replay info', () => {
    const r = PracticeJoinAck.safeParse({
      practiceId: 'p1',
      initialFen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
      moves: [],
      fen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
      ply: 0,
      level: 5,
      colour: 'b',
      mode: 'replay',
      status: 'active',
      onBook: true,
    })
    expect(r.success).toBe(true)
  })
})
