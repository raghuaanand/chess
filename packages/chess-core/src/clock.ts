/**
 * Server clock maths (spec 03, `time-controls` skill). Pure: the caller passes server time `nowMs`.
 * All times are integer milliseconds.
 */
import type { TimeControl } from './time-control.js'
import { DAY_MS } from './time-control.js'
import { other, type Colour } from './types.js'

export interface ClockConfig {
  /** No clock during each side's first move; a first-move timer runs instead. PARITY: unconfirmed. */
  clockStartsAfterFirstMoves: boolean
  /** Time each side has to make their first move before the game is aborted. PARITY: unconfirmed. */
  firstMoveTimeoutMs: number
  /** Add the increment after a side's first move too. PARITY: unconfirmed (parity item 30). */
  incrementOnFirstMove: boolean
  maxLagCreditPerMoveMs: number
  premoveMaxLagCreditMs: number
  lagQuotaStartMs: number
  lagQuotaMaxMs: number
  lagQuotaRefillPerMoveMs: number
  /** A move received up to this long after the flag time is still processed. */
  flagGraceMs: number
}

export const DEFAULT_CLOCK_CONFIG: ClockConfig = {
  clockStartsAfterFirstMoves: true,
  firstMoveTimeoutMs: 30_000,
  incrementOnFirstMove: false,
  maxLagCreditPerMoveMs: 500,
  premoveMaxLagCreditMs: 100,
  lagQuotaStartMs: 2_000,
  lagQuotaMaxMs: 2_000,
  lagQuotaRefillPerMoveMs: 100,
  flagGraceMs: 100,
}

export interface ClockState {
  remainingMs: { w: number; b: number }
  /** Server ms when the running side's clock started; null while clocks are not running. */
  turnStartedAt: number | null
  sideToMove: Colour
  incrementMs: number
  lagQuotaMs: { w: number; b: number }
  /** Half-moves made so far. */
  plies: number
  /** While a first move is pending (clocks not running): when it must be made by. */
  firstMoveDeadlineAt: number | null
}

export interface MoveTiming {
  mover: Colour
  /** Server receive time of the move. */
  nowMs: number
  /** Client-reported think time; can only reduce lag credit. */
  clientThinkMs: number
  premove: boolean
}

export type ClockResult =
  | {
      kind: 'ok'
      clock: ClockState
      /** Time charged to the mover for this move. */
      moveTimeMs: number
      lagCreditMs: number
    }
  /** The mover's time ran out before the move arrived (beyond the grace window). */
  | { kind: 'flagged'; side: Colour }
  /** A first move arrived after its first-move deadline: the game is aborted. */
  | { kind: 'first_move_timeout'; side: Colour }
  | { kind: 'not_your_turn' }

export function startClock(
  tc: Extract<TimeControl, { kind: 'live' }>,
  nowMs: number,
  cfg: ClockConfig = DEFAULT_CLOCK_CONFIG,
  sideToMove: Colour = 'w',
): ClockState {
  const running = !cfg.clockStartsAfterFirstMoves
  return {
    remainingMs: { w: tc.baseMs, b: tc.baseMs },
    turnStartedAt: running ? nowMs : null,
    sideToMove,
    incrementMs: tc.incrementMs,
    lagQuotaMs: { w: cfg.lagQuotaStartMs, b: cfg.lagQuotaStartMs },
    plies: 0,
    firstMoveDeadlineAt: running ? null : nowMs + cfg.firstMoveTimeoutMs,
  }
}

const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x))

/**
 * Lag credit for one move: network lag ≈ server gap − client think time,
 * capped per move (lower for premoves) and by the side's remaining quota.
 */
export function lagCredit(
  serverGapMs: number,
  clientThinkMs: number,
  premove: boolean,
  quotaMs: number,
  cfg: ClockConfig = DEFAULT_CLOCK_CONFIG,
): number {
  const cap = premove ? cfg.premoveMaxLagCreditMs : cfg.maxLagCreditPerMoveMs
  const think = Math.max(0, Math.round(clientThinkMs))
  return Math.min(clamp(serverGapMs - think, 0, cap), Math.max(0, quotaMs))
}

export function applyMoveToClock(
  clock: ClockState,
  timing: MoveTiming,
  cfg: ClockConfig = DEFAULT_CLOCK_CONFIG,
): ClockResult {
  const S = timing.mover
  if (S !== clock.sideToMove) return { kind: 'not_your_turn' }
  const t = timing.nowMs

  // First moves while clocks are not running: only the first-move timer applies.
  if (clock.turnStartedAt === null) {
    if (clock.firstMoveDeadlineAt !== null && t > clock.firstMoveDeadlineAt + cfg.flagGraceMs) {
      return { kind: 'first_move_timeout', side: S }
    }
    const plies = clock.plies + 1
    const bothMoved = plies >= 2
    const inc = cfg.incrementOnFirstMove ? clock.incrementMs : 0
    return {
      kind: 'ok',
      moveTimeMs: 0,
      lagCreditMs: 0,
      clock: {
        ...clock,
        remainingMs: { ...clock.remainingMs, [S]: clock.remainingMs[S] + inc },
        sideToMove: other(S),
        plies,
        turnStartedAt: bothMoved ? t : null,
        firstMoveDeadlineAt: bothMoved ? null : t + cfg.firstMoveTimeoutMs,
      },
    }
  }

  const serverGapMs = Math.max(0, t - clock.turnStartedAt)
  // Refill first (up to the max), then spend: from a full quota a 500 ms credit leaves max − 500 (spec 03 test 7).
  const quota = Math.min(cfg.lagQuotaMaxMs, clock.lagQuotaMs[S] + cfg.lagQuotaRefillPerMoveMs)
  const credit = lagCredit(serverGapMs, timing.clientThinkMs, timing.premove, quota, cfg)
  const charged = serverGapMs - credit
  const left = clock.remainingMs[S] - charged
  if (left <= 0) {
    // Grace: a move that reached the server within `flagGraceMs` of the flag time is still played.
    const lateByMs = serverGapMs - clock.remainingMs[S]
    if (lateByMs > cfg.flagGraceMs) return { kind: 'flagged', side: S }
  }
  const after = Math.max(0, left) + clock.incrementMs
  return {
    kind: 'ok',
    moveTimeMs: charged,
    lagCreditMs: credit,
    clock: {
      ...clock,
      remainingMs: { ...clock.remainingMs, [S]: after },
      lagQuotaMs: {
        ...clock.lagQuotaMs,
        [S]: quota - credit,
      },
      sideToMove: other(S),
      plies: clock.plies + 1,
      turnStartedAt: t,
      firstMoveDeadlineAt: null,
    },
  }
}

/** Server time at which the side to move runs out (before grace); null while clocks are not running. */
export function flagAt(clock: ClockState): number | null {
  if (clock.turnStartedAt === null) return null
  return clock.turnStartedAt + clock.remainingMs[clock.sideToMove]
}

/**
 * When the game owner should next wake up: the flag time plus grace, or the first-move deadline plus grace.
 */
export function nextDeadline(
  clock: ClockState,
  cfg: ClockConfig = DEFAULT_CLOCK_CONFIG,
): { kind: 'flag' | 'first_move'; side: Colour; atMs: number } | null {
  const f = flagAt(clock)
  if (f !== null) return { kind: 'flag', side: clock.sideToMove, atMs: f + cfg.flagGraceMs }
  if (clock.firstMoveDeadlineAt !== null) {
    return { kind: 'first_move', side: clock.sideToMove, atMs: clock.firstMoveDeadlineAt + cfg.flagGraceMs }
  }
  return null
}

/** Called when a deadline timer fires: who (if anyone) has run out at `nowMs`. */
export function checkTimeout(
  clock: ClockState,
  nowMs: number,
  cfg: ClockConfig = DEFAULT_CLOCK_CONFIG,
): { kind: 'flag' | 'first_move'; side: Colour } | null {
  const d = nextDeadline(clock, cfg)
  if (d && nowMs >= d.atMs) return { kind: d.kind, side: d.side }
  return null
}

/** Both clocks as they stand at `nowMs` (running side reduced, never below 0). For snapshots and display. */
export function remainingAt(clock: ClockState, nowMs: number): { w: number; b: number } {
  if (clock.turnStartedAt === null) return { ...clock.remainingMs }
  const S = clock.sideToMove
  const left = clock.remainingMs[S] - Math.max(0, nowMs - clock.turnStartedAt)
  return { ...clock.remainingMs, [S]: Math.max(0, left) }
}

/** Daily games: the side to move must move by this time. */
export function dailyDeadline(lastMoveAtMs: number, daysPerMove: number): number {
  return lastMoveAtMs + daysPerMove * DAY_MS
}
