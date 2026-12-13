import { DEFAULT_CLOCK_CONFIG, startClock, STARTING_FEN } from '@chess/chess-core'
import { describe, expect, it } from 'vitest'
import { applyMoveCommand, canOfferDraw, colourOfPly, type MoveCommand } from './rules.js'
import type { GameRecord } from './types.js'

const T0 = 1_000_000
const player = (userId: string) => ({ userId, username: userId, rating: 800, provisional: true })

function game(over: Partial<GameRecord> = {}): GameRecord {
  return {
    id: 'g1',
    white: player('W'),
    black: player('B'),
    timeControl: { kind: 'live', baseMs: 180_000, incrementMs: 2_000 },
    category: 'blitz',
    rated: true,
    evalOptIn: false,
    initialFen: STARTING_FEN,
    fen: STARTING_FEN,
    sideToMove: 'w',
    moves: [],
    moveIds: {},
    status: 'created',
    clock: startClock({ kind: 'live', baseMs: 180_000, incrementMs: 2_000 }, T0),
    createdAt: T0,
    startedAt: null,
    endedAt: null,
    end: null,
    drawOffer: null,
    drawOffers: { w: 0, b: 0 },
    lastDrawOfferPly: { w: null, b: null },
    disconnectedAt: { w: null, b: null },
    rematch: null,
    persisted: false,
    ...over,
  }
}

let n = 0
const cmd = (userId: string, ply: number, uci: string, extra: Partial<MoveCommand> = {}): MoveCommand => ({
  userId,
  moveId: `00000000-0000-4000-8000-${String(++n).padStart(12, '0')}`,
  ply,
  uci,
  clientThinkMs: 0,
  premove: false,
  ...extra,
})

/** Play a list of moves, alternating W/B, returning the final record. */
function play(g: GameRecord, ucis: string[], start = T0 + 1000, step = 1000): GameRecord {
  let cur = g
  ucis.forEach((u, i) => {
    const o = applyMoveCommand(cur, cmd(i % 2 === 0 ? 'W' : 'B', cur.moves.length, u), start + i * step, DEFAULT_CLOCK_CONFIG)
    if (o.kind !== 'ok') throw new Error(`move ${u}: ${JSON.stringify(o)}`)
    cur = o.game
  })
  return cur
}

describe('applyMoveCommand', () => {
  it('rejects non-players, stale plies, wrong turn and illegal moves without changes', () => {
    const g = game()
    expect(applyMoveCommand(g, cmd('X', 0, 'e2e4'), T0, DEFAULT_CLOCK_CONFIG)).toEqual({ kind: 'error', code: 'NOT_A_PLAYER' })
    expect(applyMoveCommand(g, cmd('W', 1, 'e2e4'), T0, DEFAULT_CLOCK_CONFIG)).toEqual({ kind: 'error', code: 'STALE_PLY' })
    expect(applyMoveCommand(g, cmd('B', 0, 'e7e5'), T0, DEFAULT_CLOCK_CONFIG)).toEqual({ kind: 'error', code: 'NOT_YOUR_TURN' })
    expect(applyMoveCommand(g, cmd('W', 0, 'e2e5'), T0, DEFAULT_CLOCK_CONFIG)).toEqual({ kind: 'error', code: 'ILLEGAL_MOVE' })
  })

  it('treats a repeated moveId as a duplicate', () => {
    const c = cmd('W', 0, 'e2e4')
    const o = applyMoveCommand(game(), c, T0 + 10, DEFAULT_CLOCK_CONFIG)
    expect(o.kind).toBe('ok')
    if (o.kind !== 'ok') return
    expect(applyMoveCommand(o.game, c, T0 + 20, DEFAULT_CLOCK_CONFIG)).toEqual({ kind: 'duplicate' })
  })

  it('starts the game after both first moves and charges no time for them', () => {
    const g = play(game(), ['e2e4', 'e7e5'])
    expect(g.status).toBe('started')
    expect(g.startedAt).toBe(T0 + 2000)
    expect(g.clock.remainingMs).toEqual({ w: 180_000, b: 180_000 })
    expect(g.clock.turnStartedAt).toBe(T0 + 2000)
  })

  it('charges think time and adds the increment from the third ply', () => {
    const g = play(game(), ['e2e4', 'e7e5', 'g1f3'], T0 + 1000, 5000)
    // White's clock ran from Black's first move (T0+6000) to T0+11000: 5 s, minus 500 ms lag credit
    // (client reported 0 ms thinking, so the server credits up to the 500 ms cap), +2 s increment.
    expect(g.moves[2]!.clockW).toBe(180_000 - 5_000 + 500 + 2_000)
  })

  it('ends on checkmate (fool\'s mate)', () => {
    const g = play(game(), ['f2f3', 'e7e5', 'g2g4'])
    const o = applyMoveCommand(g, cmd('B', 3, 'd8h4'), T0 + 9000, DEFAULT_CLOCK_CONFIG)
    expect(o.kind).toBe('ok')
    if (o.kind !== 'ok') return
    expect(o.end).toEqual({ result: '0-1', termination: 'checkmate', winner: 'b' })
    expect(o.game.status).toBe('ended')
    expect(o.game.clock.turnStartedAt).toBeNull()
  })

  it('ends the game on time when the move comes too late', () => {
    const g = play(game(), ['e2e4', 'e7e5'])
    const o = applyMoveCommand(g, cmd('W', 2, 'g1f3'), T0 + 2000 + 180_000 + 5_000, DEFAULT_CLOCK_CONFIG)
    expect(o.kind).toBe('timeout')
    if (o.kind !== 'timeout') return
    expect(o.end).toEqual({ result: '0-1', termination: 'timeout', winner: 'b' })
    expect(o.game.clock.remainingMs.w).toBe(0)
  })

  it('aborts when the first move misses its deadline', () => {
    const o = applyMoveCommand(game(), cmd('W', 0, 'e2e4'), T0 + 31_000, DEFAULT_CLOCK_CONFIG)
    expect(o.kind).toBe('timeout')
    if (o.kind === 'timeout') expect(o.game.status).toBe('aborted')
  })

  it("a move declines the opponent's draw offer", () => {
    const g = { ...play(game(), ['e2e4', 'e7e5']), drawOffer: { by: 'b' as const, ply: 2 } }
    const o = applyMoveCommand(g, cmd('W', 2, 'g1f3'), T0 + 5000, DEFAULT_CLOCK_CONFIG)
    expect(o.kind === 'ok' && o.declinedDrawBy).toBe('w')
    expect(o.kind === 'ok' && o.game.drawOffer).toBeNull()
  })

  it('daily games reset the mover allowance', () => {
    const DAY = 86_400_000
    const g = game({
      timeControl: { kind: 'daily', daysPerMove: 2 },
      category: 'daily',
      clock: { remainingMs: { w: 2 * DAY, b: 2 * DAY }, turnStartedAt: T0, sideToMove: 'w', incrementMs: 0, lagQuotaMs: { w: 0, b: 0 }, plies: 0, firstMoveDeadlineAt: null },
    })
    const o = applyMoveCommand(g, cmd('W', 0, 'e2e4'), T0 + DAY, DEFAULT_CLOCK_CONFIG)
    expect(o.kind === 'ok' && o.game.clock.remainingMs.w).toBe(2 * DAY)
    expect(applyMoveCommand(g, cmd('W', 0, 'e2e4'), T0 + 3 * DAY, DEFAULT_CLOCK_CONFIG).kind).toBe('timeout')
  })
})

describe('canOfferDraw', () => {
  it('needs a started game, limits offers and requires an opponent move between offers', () => {
    expect(canOfferDraw(game(), 'w', 3)).toBe('NOT_ALLOWED')
    const g = play(game(), ['e2e4', 'e7e5'])
    expect(canOfferDraw(g, 'w', 3)).toBeNull()
    const offered = { ...g, lastDrawOfferPly: { w: 2, b: null }, drawOffers: { w: 1, b: 0 } }
    expect(canOfferDraw(offered, 'w', 3)).toBe('DRAW_OFFER_LIMIT')
    const afterReply = play(offered, ['g1f3', 'b8c6'], T0 + 10_000)
    expect(canOfferDraw({ ...afterReply, lastDrawOfferPly: { w: 2, b: null }, drawOffers: { w: 1, b: 0 } }, 'w', 3)).toBeNull()
    expect(canOfferDraw({ ...afterReply, drawOffers: { w: 3, b: 0 } }, 'w', 3)).toBe('DRAW_OFFER_LIMIT')
  })

  it('colourOfPly follows the side that starts', () => {
    expect([0, 1, 2].map((p) => colourOfPly('w', p))).toEqual(['w', 'b', 'w'])
    expect([0, 1].map((p) => colourOfPly('b', p))).toEqual(['b', 'w'])
  })
})
