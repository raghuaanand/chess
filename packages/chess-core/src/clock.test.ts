import { describe, expect, it } from 'vitest'
import {
  applyMoveToClock,
  checkTimeout,
  DEFAULT_CLOCK_CONFIG,
  flagAt,
  lagCredit,
  nextDeadline,
  remainingAt,
  startClock,
  dailyDeadline,
  type ClockState,
  type ClockResult,
} from './clock.js'

const tc32 = { kind: 'live', baseMs: 180_000, incrementMs: 2_000 } as const
const T0 = 1_000_000

function ok(r: ClockResult): Extract<ClockResult, { kind: 'ok' }> {
  if (r.kind !== 'ok') throw new Error(`expected ok, got ${r.kind}`)
  return r
}

/** A 3|2 clock where both first moves are made and White's clock runs from `at`. */
function running(at = T0, white = 10_000, black = 180_000): ClockState {
  return {
    remainingMs: { w: white, b: black },
    turnStartedAt: at,
    sideToMove: 'w',
    incrementMs: 2_000,
    lagQuotaMs: { w: 2_000, b: 2_000 },
    plies: 2,
    firstMoveDeadlineAt: null,
  }
}
const move = (mover: 'w' | 'b', nowMs: number, clientThinkMs: number, premove = false) => ({
  mover,
  nowMs,
  clientThinkMs,
  premove,
})

describe('first moves (clockStartsAfterFirstMoves = true)', () => {
  it('starts with no running clock and a 30 s first-move deadline', () => {
    const c = startClock(tc32, T0)
    expect(c.turnStartedAt).toBeNull()
    expect(c.firstMoveDeadlineAt).toBe(T0 + 30_000)
    expect(flagAt(c)).toBeNull()
    expect(nextDeadline(c)).toEqual({ kind: 'first_move', side: 'w', atMs: T0 + 30_100 })
  })
  it('first moves cost nothing and get no increment; White’s clock starts after Black’s first move', () => {
    const c0 = startClock(tc32, T0)
    const r1 = ok(applyMoveToClock(c0, move('w', T0 + 20_000, 20_000)))
    expect(r1.clock.remainingMs).toEqual({ w: 180_000, b: 180_000 })
    expect(r1.clock.turnStartedAt).toBeNull()
    expect(r1.clock.firstMoveDeadlineAt).toBe(T0 + 50_000)
    const r2 = ok(applyMoveToClock(r1.clock, move('b', T0 + 25_000, 5_000)))
    expect(r2.clock.turnStartedAt).toBe(T0 + 25_000)
    expect(r2.clock.firstMoveDeadlineAt).toBeNull()
    expect(r2.clock.sideToMove).toBe('w')
    expect(flagAt(r2.clock)).toBe(T0 + 25_000 + 180_000)
  })
  it('incrementOnFirstMove adds the increment', () => {
    const cfg = { ...DEFAULT_CLOCK_CONFIG, incrementOnFirstMove: true }
    const r = ok(applyMoveToClock(startClock(tc32, T0, cfg), move('w', T0 + 1_000, 1_000), cfg))
    expect(r.clock.remainingMs.w).toBe(182_000)
  })
  it('a first move after the deadline (+ grace) aborts', () => {
    const c = startClock(tc32, T0)
    expect(applyMoveToClock(c, move('w', T0 + 30_100, 0)).kind).toBe('ok')
    expect(applyMoveToClock(c, move('w', T0 + 30_101, 0))).toEqual({ kind: 'first_move_timeout', side: 'w' })
    expect(checkTimeout(c, T0 + 30_100)).toEqual({ kind: 'first_move', side: 'w' })
    expect(checkTimeout(c, T0 + 30_099)).toBeNull()
  })
  it('clocks run from the start when the flag is off', () => {
    const cfg = { ...DEFAULT_CLOCK_CONFIG, clockStartsAfterFirstMoves: false }
    const c = startClock(tc32, T0, cfg)
    expect(c.turnStartedAt).toBe(T0)
    expect(c.firstMoveDeadlineAt).toBeNull()
    const r = ok(applyMoveToClock(c, move('w', T0 + 3_000, 3_000), cfg))
    expect(r.clock.remainingMs.w).toBe(180_000 - 3_000 + 2_000)
  })
})

describe('spec 03 acceptance tests', () => {
  it('2: White at 10 000 moves after 4 000 with no credit → 8 000 (with 2 s increment)', () => {
    const r = ok(applyMoveToClock(running(), move('w', T0 + 4_000, 4_000)))
    expect(r.clock.remainingMs.w).toBe(8_000)
    expect(r.moveTimeMs).toBe(4_000)
    expect(r.lagCreditMs).toBe(0)
    expect(r.clock.sideToMove).toBe('b')
    expect(r.clock.turnStartedAt).toBe(T0 + 4_000)
  })
  it('5: a move 50 ms after the flag time is inside the 100 ms grace and is played', () => {
    const r = ok(applyMoveToClock(running(), move('w', T0 + 10_050, 10_050)))
    expect(r.clock.remainingMs.w).toBe(0 + 2_000)
  })
  it('… but 101 ms late is a flag', () => {
    expect(applyMoveToClock(running(), move('w', T0 + 10_101, 10_101))).toEqual({ kind: 'flagged', side: 'w' })
  })
  it('6: client claims 3 000 ms think with a 1 000 ms gap → no credit', () => {
    expect(lagCredit(1_000, 3_000, false, 2_000)).toBe(0)
    const r = ok(applyMoveToClock(running(), move('w', T0 + 1_000, 3_000)))
    expect(r.lagCreditMs).toBe(0)
    expect(r.clock.remainingMs.w).toBe(10_000 - 1_000 + 2_000)
  })
  it('7: 900 ms requested → 500 credited, quota drops by 500', () => {
    const r = ok(applyMoveToClock(running(), move('w', T0 + 5_000, 4_100)))
    expect(r.lagCreditMs).toBe(500)
    expect(r.moveTimeMs).toBe(4_500)
    expect(r.clock.lagQuotaMs.w).toBe(1_500)
    expect(r.clock.remainingMs.w).toBe(10_000 - 4_500 + 2_000)
  })
})

describe('lag credit', () => {
  it('premoves get at most 100 ms', () => {
    expect(lagCredit(1_000, 0, true, 2_000)).toBe(100)
  })
  it('is limited by the remaining quota', () => {
    expect(lagCredit(5_000, 4_000, false, 300)).toBe(300)
  })
  it('never negative and never more than the gap', () => {
    expect(lagCredit(200, 0, false, 2_000)).toBe(200)
    expect(lagCredit(0, 0, false, 2_000)).toBe(0)
  })
  it('quota refills 100 per move up to 2 000', () => {
    let c = running(T0, 60_000, 60_000)
    c = { ...c, lagQuotaMs: { w: 1_000, b: 2_000 } }
    const r = ok(applyMoveToClock(c, move('w', T0 + 1_000, 1_000)))
    expect(r.clock.lagQuotaMs.w).toBe(1_100)
    const full = ok(applyMoveToClock(running(T0, 60_000), move('w', T0 + 1_000, 1_000)))
    expect(full.clock.lagQuotaMs.w).toBe(2_000)
  })
  it('credit can save a move that would otherwise flag', () => {
    // 10 000 left, gap 10 300, client says it thought 9 900 → 400 lag credit → charged 9 900
    const r = ok(applyMoveToClock(running(), move('w', T0 + 10_300, 9_900)))
    expect(r.lagCreditMs).toBe(400)
    expect(r.clock.remainingMs.w).toBe(100 + 2_000)
  })
})

describe('flag timing and display', () => {
  it('flagAt / nextDeadline / checkTimeout', () => {
    const c = running()
    expect(flagAt(c)).toBe(T0 + 10_000)
    expect(nextDeadline(c)).toEqual({ kind: 'flag', side: 'w', atMs: T0 + 10_100 })
    expect(checkTimeout(c, T0 + 10_099)).toBeNull()
    expect(checkTimeout(c, T0 + 10_100)).toEqual({ kind: 'flag', side: 'w' })
  })
  it('remainingAt reduces only the running side, floored at 0', () => {
    expect(remainingAt(running(), T0 + 3_000)).toEqual({ w: 7_000, b: 180_000 })
    expect(remainingAt(running(), T0 + 99_000)).toEqual({ w: 0, b: 180_000 })
    expect(remainingAt(startClock(tc32, T0), T0 + 5_000)).toEqual({ w: 180_000, b: 180_000 })
  })
  it('rejects a move by the side not to move', () => {
    expect(applyMoveToClock(running(), move('b', T0 + 1, 0))).toEqual({ kind: 'not_your_turn' })
  })
  it('daily deadline', () => {
    expect(dailyDeadline(T0, 3)).toBe(T0 + 3 * 86_400_000)
  })
})
