'use client'
import * as React from 'react'
import { remainingAt, type ClockState } from '@chess/chess-core'
import { cn } from '../lib/cn'

/** Format a clock: h:mm:ss (≥1h), m:ss (≥20 s), s.t below 20 s (tenths; PARITY: unconfirmed, see parity item 29). */
export function formatClock(ms: number, tenthsBelowMs = 20_000): string {
  const t = Math.max(0, ms)
  if (t < tenthsBelowMs) {
    const tenths = Math.floor(t / 100)
    return `${Math.floor(tenths / 10)}.${tenths % 10}`
  }
  const totalSec = Math.floor(t / 1000)
  const h = Math.floor(totalSec / 3600)
  const m = Math.floor((totalSec % 3600) / 60)
  const s = totalSec % 60
  const ss = String(s).padStart(2, '0')
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`
}

/** What the server sent last: remaining ms per side, side to move, and whether the clock is running. */
export type ClockSnapshot = {
  remainingMs: { w: number; b: number }
  sideToMove: 'w' | 'b'
  running: boolean
  /** Local `performance.now()` when the snapshot arrived. */
  receivedAt: number
}

/**
 * Display clock = last server snapshot + local elapsed time (never counts up, snaps to every snapshot).
 * Uses chess-core `remainingAt` with a synthetic local ClockState.
 */
export function displayRemaining(snap: ClockSnapshot, now: number): { w: number; b: number } {
  const state: ClockState = {
    remainingMs: snap.remainingMs,
    turnStartedAt: snap.running ? snap.receivedAt : null,
    sideToMove: snap.sideToMove,
    incrementMs: 0,
    lagQuotaMs: { w: 0, b: 0 },
    plies: 0,
    firstMoveDeadlineAt: null,
  }
  return remainingAt(state, now)
}

export function useDisplayClock(snap: ClockSnapshot | null, intervalMs = 100): { w: number; b: number } | null {
  const [now, setNow] = React.useState(() => (typeof performance === 'undefined' ? 0 : performance.now()))
  React.useEffect(() => {
    if (!snap?.running) return
    const id = window.setInterval(() => setNow(performance.now()), intervalMs)
    const onVis = () => setNow(performance.now())
    document.addEventListener('visibilitychange', onVis)
    return () => {
      window.clearInterval(id)
      document.removeEventListener('visibilitychange', onVis)
    }
  }, [snap, intervalMs])
  if (!snap) return null
  return displayRemaining(snap, Math.max(now, snap.receivedAt))
}

export function Clock({
  ms,
  active,
  lowTimeMs = 20_000,
  className,
  label,
}: {
  ms: number
  active: boolean
  lowTimeMs?: number
  className?: string
  label?: string
}) {
  const low = ms < lowTimeMs
  return (
    <div
      role="timer"
      aria-label={label}
      aria-live="off"
      className={cn(
        'min-w-24 rounded-md px-3 py-1.5 text-right font-semibold tabular-nums text-2xl transition-colors',
        active ? 'bg-elevated text-text shadow-1 ring-1 ring-border' : 'bg-surface text-muted',
        active && low && 'bg-danger/15 text-danger ring-danger/40',
        className,
      )}
    >
      {formatClock(ms)}
    </div>
  )
}
