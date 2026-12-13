import type { TimeControl } from '../time-control.js'

export interface Preset {
  /** Stable id, e.g. `3+2`, `30s+0`, `daily-3`. */
  id: string
  tc: TimeControl
  /** `main` = shown first in the picker, `more` = under "More". */
  group: 'main' | 'more'
}

const s = 1000
const m = 60 * s
const live = (baseMs: number, incrementSec: number): TimeControl => ({
  kind: 'live',
  baseMs,
  incrementMs: incrementSec * s,
})

// PARITY: unconfirmed — our best knowledge of Chess.com's picker. Source: docs/features/03-time-controls-clocks.md
// ("Presets (verify)"); checklist in docs/research/chesscom-parity.md. Change values here only.
export const PRESETS: readonly Preset[] = [
  // Bullet
  { id: '1+0', tc: live(1 * m, 0), group: 'main' },
  { id: '1+1', tc: live(1 * m, 1), group: 'main' },
  { id: '2+1', tc: live(2 * m, 1), group: 'main' },
  { id: '30s+0', tc: live(30 * s, 0), group: 'more' },
  { id: '20s+1', tc: live(20 * s, 1), group: 'more' },
  // Blitz
  { id: '3+0', tc: live(3 * m, 0), group: 'main' },
  { id: '3+2', tc: live(3 * m, 2), group: 'main' },
  { id: '5+0', tc: live(5 * m, 0), group: 'main' },
  { id: '5+2', tc: live(5 * m, 2), group: 'more' },
  { id: '5+5', tc: live(5 * m, 5), group: 'more' },
  // Rapid
  { id: '10+0', tc: live(10 * m, 0), group: 'main' },
  { id: '15+10', tc: live(15 * m, 10), group: 'main' },
  { id: '30+0', tc: live(30 * m, 0), group: 'main' },
  { id: '10+5', tc: live(10 * m, 5), group: 'more' },
  { id: '20+0', tc: live(20 * m, 0), group: 'more' },
  { id: '60+0', tc: live(60 * m, 0), group: 'more' },
  // Daily
  { id: 'daily-1', tc: { kind: 'daily', daysPerMove: 1 }, group: 'main' },
  { id: 'daily-3', tc: { kind: 'daily', daysPerMove: 3 }, group: 'main' },
  { id: 'daily-7', tc: { kind: 'daily', daysPerMove: 7 }, group: 'main' },
  { id: 'daily-2', tc: { kind: 'daily', daysPerMove: 2 }, group: 'more' },
  { id: 'daily-5', tc: { kind: 'daily', daysPerMove: 5 }, group: 'more' },
  { id: 'daily-14', tc: { kind: 'daily', daysPerMove: 14 }, group: 'more' },
]

/** Custom limits (spec 03 "Custom time controls"). */
export const CUSTOM_LIMITS = {
  /** Live base: 30 s, or whole minutes 1–180. */
  liveBaseMs: { allowedSeconds: [30], minMinutes: 1, maxMinutes: 180 },
  /** Live increment: whole seconds 0–60. */
  incrementSec: { min: 0, max: 60 },
  daysPerMove: { min: 1, max: 14 },
} as const
