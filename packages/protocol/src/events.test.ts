import { describe, expect, it } from 'vitest'
import {
  clientCommands,
  COMMAND_NAMES,
  FACT_NAMES,
  parseCommand,
  parseFact,
  serverFacts,
  type CommandName,
  type FactName,
} from './events.js'

/** Every event named in docs/features/02, 04, 05, 06, 07 (+ practice:join, see practice.ts). */
const SPEC_COMMANDS = [
  'presence:heartbeat',
  'challenge:create',
  'challenge:cancel',
  'challenge:accept',
  'challenge:decline',
  'game:join',
  'game:move',
  'game:abort',
  'game:resign',
  'game:draw:offer',
  'game:draw:accept',
  'game:draw:decline',
  'game:claim-win',
  'game:claim-draw',
  'game:rematch:offer',
  'game:rematch:accept',
  'game:rematch:decline',
  'eval:subscribe',
  'eval:unsubscribe',
  'practice:join',
  'practice:move',
  'practice:takeback',
  'practice:hint',
  'practice:resign',
] as const

const SPEC_FACTS = [
  'presence:update',
  'challenge:received',
  'challenge:updated',
  'game:start',
  'game:moved',
  'game:clock',
  'game:draw:offered',
  'game:draw:declined',
  'game:opponent:connection',
  'game:end',
  'game:rematch:offered',
  'game:rematch:declined',
  'eval:update',
  'review:progress',
  'review:ready',
  'practice:moved',
  'practice:end',
] as const

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'
const AFTER_E4 = 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq e3 0 1'
const player = (id: string, name: string) => ({ userId: id, username: name, rating: 1200, provisional: true })
const clocks = { remainingMs: { w: 180_000, b: 180_000 }, sideToMove: 'w', serverNow: 1_700_000_000_000 }
const blitz = { kind: 'live', baseMs: 180_000, incrementMs: 2_000 }
const MOVE_ID = '0b6c3d5e-8f1a-4a2b-9c3d-1e2f3a4b5c6d'

const validCommands: Record<CommandName, unknown> = {
  'presence:heartbeat': {},
  'challenge:create': { toUserId: 'u2', timeControl: blitz, colour: 'random', rated: true },
  'challenge:cancel': { challengeId: 'c1' },
  'challenge:accept': { challengeId: 'c1' },
  'challenge:decline': { challengeId: 'c1', reason: 'timeControl' },
  'game:join': { gameId: 'g1' },
  'game:move': { gameId: 'g1', moveId: MOVE_ID, ply: 0, uci: 'e2e4', clientThinkMs: 1200, premove: false },
  'game:abort': { gameId: 'g1' },
  'game:resign': { gameId: 'g1' },
  'game:draw:offer': { gameId: 'g1' },
  'game:draw:accept': { gameId: 'g1' },
  'game:draw:decline': { gameId: 'g1' },
  'game:claim-win': { gameId: 'g1' },
  'game:claim-draw': { gameId: 'g1' },
  'game:rematch:offer': { gameId: 'g1' },
  'game:rematch:accept': { gameId: 'g1' },
  'game:rematch:decline': { gameId: 'g1' },
  'eval:subscribe': { gameId: 'g1' },
  'eval:unsubscribe': { gameId: 'g1' },
  'practice:join': { practiceId: 'p1' },
  'practice:move': { practiceId: 'p1', ply: 4, uci: 'g1f3' },
  'practice:takeback': { practiceId: 'p1' },
  'practice:hint': { practiceId: 'p1' },
  'practice:resign': { practiceId: 'p1' },
}

const invalidCommands: Record<CommandName, unknown> = {
  'presence:heartbeat': { extra: 1 },
  'challenge:create': { toUserId: 'u2', timeControl: { kind: 'live', baseMs: 0, incrementMs: 0 }, colour: 'w', rated: true },
  'challenge:cancel': {},
  'challenge:accept': { challengeId: 'bad id!' },
  'challenge:decline': { challengeId: 'c1', reason: 'rude' },
  'game:join': { gameId: '' },
  'game:move': { gameId: 'g1', moveId: 'not-a-uuid', ply: 0, uci: 'e2e4', clientThinkMs: 0, premove: false },
  'game:abort': null,
  'game:resign': { gameId: 42 },
  'game:draw:offer': {},
  'game:draw:accept': {},
  'game:draw:decline': {},
  'game:claim-win': {},
  'game:claim-draw': {},
  'game:rematch:offer': {},
  'game:rematch:accept': {},
  'game:rematch:decline': {},
  'eval:subscribe': {},
  'eval:unsubscribe': {},
  'practice:join': {},
  'practice:move': { practiceId: 'p1', ply: -1, uci: 'g1f3' },
  'practice:takeback': {},
  'practice:hint': {},
  'practice:resign': {},
}

const validFacts: Record<FactName, unknown> = {
  'presence:update': { userId: 'u1', status: 'playing', gameId: 'g1' },
  'challenge:received': {
    challenge: {
      challengeId: 'c1',
      from: player('u1', 'alice'),
      toUserId: 'u2',
      timeControl: blitz,
      colour: 'random',
      rated: true,
      status: 'pending',
      createdAt: 1,
      expiresAt: 60_001,
    },
  },
  'challenge:updated': { challengeId: 'c1', status: 'accepted', gameId: 'g1' },
  'game:start': {
    gameId: 'g1',
    ply: 0,
    white: player('u1', 'alice'),
    black: player('u2', 'bob'),
    timeControl: blitz,
    category: 'blitz',
    rated: true,
    initialFen: START,
    ...clocks,
    firstMoveDeadline: 1_700_000_030_000,
  },
  'game:moved': { gameId: 'g1', ply: 0, san: 'e4', uci: 'e2e4', fen: AFTER_E4, moveId: MOVE_ID, ...clocks, sideToMove: 'b' },
  'game:clock': { gameId: 'g1', ply: 3, ...clocks },
  'game:draw:offered': { gameId: 'g1', ply: 10, by: 'w' },
  'game:draw:declined': { gameId: 'g1', ply: 10, by: 'b' },
  'game:opponent:connection': { gameId: 'g1', ply: 10, connected: false, claimableAt: 1_700_000_060_000 },
  'game:end': {
    gameId: 'g1',
    ply: 41,
    result: '1/2-1/2',
    termination: 'timeout_vs_insufficient',
    remainingMs: { w: 0, b: 3200 },
    ratingChanges: [{ userId: 'u1', before: 1200, after: 1196, delta: -4, provisional: true }],
    reviewQueued: true,
  },
  'game:rematch:offered': { gameId: 'g1', ply: 41, by: 'w' },
  'game:rematch:declined': { gameId: 'g1', ply: 41, by: 'b' },
  'eval:update': {
    gameId: 'g1',
    ply: 12,
    cp: 35,
    wdl: { w: 120, d: 820, l: 60 },
    depth: 18,
    features: { cp: 35, mate: null, wdl: { w: 120, d: 820, l: 60 }, depth: 18, sideToMove: 'b' },
    prob: { w: 0.4, d: 0.35, l: 0.25 },
    modelVersion: 'v1-lichess-curve',
  },
  'review:progress': { gameId: 'g1', done: 10, total: 82 },
  'review:ready': { gameId: 'g1' },
  'practice:moved': {
    practiceId: 'p1',
    ply: 11,
    uci: 'f3e5',
    san: 'Ne5',
    fen: AFTER_E4,
    onBook: false,
    deviation: { ply: 10, realSan: 'Nf5' },
  },
  'practice:end': { practiceId: 'p1', result: '0-1', termination: 'checkmate', gameId: 'g9' },
}

describe('event registry', () => {
  it('has exactly the spec commands', () => {
    expect([...COMMAND_NAMES].sort()).toEqual([...SPEC_COMMANDS].sort())
  })
  it('has exactly the spec facts', () => {
    expect([...FACT_NAMES].sort()).toEqual([...SPEC_FACTS].sort())
  })
  it('names commands as present tense and facts as different names', () => {
    for (const f of FACT_NAMES) expect(Object.hasOwn(clientCommands, f)).toBe(false)
    for (const c of COMMAND_NAMES) expect(Object.hasOwn(serverFacts, c)).toBe(false)
  })
  it('every game fact carries gameId and ply', () => {
    for (const name of FACT_NAMES.filter((n) => n.startsWith('game:'))) {
      const shape = (serverFacts[name] as unknown as { shape: Record<string, unknown> }).shape
      expect(Object.keys(shape), name).toEqual(expect.arrayContaining(['gameId', 'ply']))
    }
  })
})

describe('parseCommand', () => {
  for (const name of SPEC_COMMANDS) {
    it(`${name}: accepts a valid payload`, () => {
      const r = parseCommand(name, validCommands[name])
      expect(r.ok, JSON.stringify(r)).toBe(true)
    })
    it(`${name}: rejects an invalid payload`, () => {
      const r = parseCommand(name, invalidCommands[name])
      expect(r.ok).toBe(false)
      if (!r.ok) expect(r.code).toBe('INVALID_PAYLOAD')
    })
  }
  it('rejects unknown events', () => {
    const r = parseCommand('game:teleport', {})
    expect(r).toMatchObject({ ok: false, code: 'INVALID_PAYLOAD' })
  })
})

describe('parseFact', () => {
  for (const name of SPEC_FACTS) {
    it(`${name}: accepts a valid payload`, () => {
      const r = parseFact(name, validFacts[name])
      expect(r.ok, JSON.stringify(r)).toBe(true)
    })
    it(`${name}: rejects garbage`, () => {
      expect(parseFact(name, { gameId: 5 }).ok).toBe(false)
    })
  }
})
