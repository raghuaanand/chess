import { DAY_MS, type ClockState, type ClockResult, type Colour } from '@chess/chess-core'

/**
 * Daily games (spec 03): each move must be made within `daysPerMove` days; the mover's allowance resets after
 * their move. Represented with the same ClockState so flagAt/nextDeadline/remainingAt work unchanged.
 */
export function startDailyClock(daysPerMove: number, nowMs: number): ClockState {
  const allowance = daysPerMove * DAY_MS
  return {
    remainingMs: { w: allowance, b: allowance },
    turnStartedAt: nowMs,
    sideToMove: 'w',
    incrementMs: 0,
    lagQuotaMs: { w: 0, b: 0 },
    plies: 0,
    firstMoveDeadlineAt: null,
  }
}

export function applyDailyMove(clock: ClockState, mover: Colour, nowMs: number, daysPerMove: number): ClockResult {
  if (mover !== clock.sideToMove) return { kind: 'not_your_turn' }
  const started = clock.turnStartedAt ?? nowMs
  const used = Math.max(0, nowMs - started)
  if (used > clock.remainingMs[mover]) return { kind: 'flagged', side: mover }
  const next: Colour = mover === 'w' ? 'b' : 'w'
  return {
    kind: 'ok',
    moveTimeMs: used,
    lagCreditMs: 0,
    clock: {
      ...clock,
      remainingMs: { ...clock.remainingMs, [mover]: daysPerMove * DAY_MS },
      sideToMove: next,
      turnStartedAt: nowMs,
      plies: clock.plies + 1,
    },
  }
}
