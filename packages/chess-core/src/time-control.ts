import { CUSTOM_LIMITS, PRESETS } from './time-control/presets.js'

export type TimeControl =
  | { kind: 'live'; baseMs: number; incrementMs: number }
  | { kind: 'daily'; daysPerMove: number }

export type Category = 'bullet' | 'blitz' | 'rapid' | 'daily'

/** Moves assumed per game when estimating its length (Lichess's documented approach). */
export const ESTIMATE_MOVES = 40

// PARITY: unconfirmed — category boundaries on the estimated time per side (spec 03 "Category").
export const CATEGORY_LIMITS_MS = { bulletBelow: 3 * 60_000, blitzBelow: 10 * 60_000 } as const

export const DAY_MS = 86_400_000

/** Estimated time per side: base + 40 × increment. */
export function estimatedMs(tc: Extract<TimeControl, { kind: 'live' }>): number {
  return tc.baseMs + ESTIMATE_MOVES * tc.incrementMs
}

export function categoryOf(tc: TimeControl): Category {
  if (tc.kind === 'daily') return 'daily'
  const est = estimatedMs(tc)
  if (est < CATEGORY_LIMITS_MS.bulletBelow) return 'bullet'
  if (est < CATEGORY_LIMITS_MS.blitzBelow) return 'blitz'
  return 'rapid'
}

/**
 * Parse `3+2`, `3|2`, `30s+0`, `30s|0`, `0.5+0` (minutes), `3d` / `3 days` / `daily-3`.
 * Returns null if the text is not a time control. Does not check custom limits.
 */
export function parseTimeControl(text: string): TimeControl | null {
  const t = text.trim().toLowerCase()
  const daily = /^(?:daily-)?(\d+)\s*(?:d|days?)?$/.exec(t)
  if (daily && (t.startsWith('daily-') || /d/.test(t))) {
    return { kind: 'daily', daysPerMove: Number(daily[1]) }
  }
  const live = /^(\d+(?:\.\d+)?)(s)?\s*[+|]\s*(\d+)$/.exec(t)
  if (!live) return null
  const base = Number(live[1])
  const baseMs = Math.round(live[2] ? base * 1000 : base * 60_000)
  return { kind: 'live', baseMs, incrementMs: Number(live[3]) * 1000 }
}

/** `3|2`, `30s|0`, `3 days`. */
export function formatTimeControl(tc: TimeControl): string {
  if (tc.kind === 'daily') return `${tc.daysPerMove} ${tc.daysPerMove === 1 ? 'day' : 'days'}`
  const inc = tc.incrementMs / 1000
  if (tc.baseMs % 60_000 === 0) return `${tc.baseMs / 60_000}|${inc}`
  return `${tc.baseMs / 1000}s|${inc}`
}

/** Stable id as used by presets: `3+2`, `30s+0`, `daily-3`. */
export function timeControlId(tc: TimeControl): string {
  if (tc.kind === 'daily') return `daily-${tc.daysPerMove}`
  const inc = tc.incrementMs / 1000
  if (tc.baseMs % 60_000 === 0) return `${tc.baseMs / 60_000}+${inc}`
  return `${tc.baseMs / 1000}s+${inc}`
}

/** PGN `TimeControl` tag: `180+2`, daily `1/259200`. */
export function pgnTimeControl(tc: TimeControl): string {
  if (tc.kind === 'daily') return `1/${(tc.daysPerMove * DAY_MS) / 1000}`
  return `${tc.baseMs / 1000}+${tc.incrementMs / 1000}`
}

export function isPreset(tc: TimeControl): boolean {
  const id = timeControlId(tc)
  return PRESETS.some((p) => p.id === id)
}

/** A preset, or a custom control inside spec 03's limits. */
export function isAllowedTimeControl(tc: TimeControl): boolean {
  if (isPreset(tc)) return true
  if (tc.kind === 'daily') {
    const { min, max } = CUSTOM_LIMITS.daysPerMove
    return Number.isInteger(tc.daysPerMove) && tc.daysPerMove >= min && tc.daysPerMove <= max
  }
  const { allowedSeconds, minMinutes, maxMinutes } = CUSTOM_LIMITS.liveBaseMs
  const baseOk =
    (allowedSeconds as readonly number[]).includes(tc.baseMs / 1000) ||
    (tc.baseMs % 60_000 === 0 && tc.baseMs >= minMinutes * 60_000 && tc.baseMs <= maxMinutes * 60_000)
  const inc = tc.incrementMs / 1000
  const incOk =
    Number.isInteger(inc) && inc >= CUSTOM_LIMITS.incrementSec.min && inc <= CUSTOM_LIMITS.incrementSec.max
  return baseOk && incOk
}
