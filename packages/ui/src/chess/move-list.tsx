'use client'
import * as React from 'react'
import { cn } from '../lib/cn'

export type MoveMark = { colour: string; label: string; symbol?: string }

/**
 * Two-column move list. `current` = plies shown (0 = start position; n = after the n-th move).
 * Clicking a move selects the position after it.
 */
export function MoveList({
  sans,
  current,
  onSelect,
  marks,
  startPly = 0,
  className,
  pendingSan,
}: {
  sans: readonly string[]
  current: number
  onSelect?: (plies: number) => void
  /** Optional badge per move index. */
  marks?: readonly (MoveMark | null | undefined)[]
  /** Ply index of the first move (when the game started from a FEN with Black to move, pass 1). */
  startPly?: number
  className?: string
  /** Our move not confirmed yet, shown faded. */
  pendingSan?: string | null
}) {
  const ref = React.useRef<HTMLOListElement>(null)
  React.useEffect(() => {
    ref.current?.querySelector('[aria-current="true"]')?.scrollIntoView({ block: 'nearest' })
  }, [current])
  const all = pendingSan ? [...sans, pendingSan] : [...sans]
  const rows: { n: number; w?: number; b?: number }[] = []
  for (let i = 0; i < all.length; i++) {
    const ply = startPly + i
    const n = Math.floor(ply / 2) + 1
    if (ply % 2 === 0 || rows.length === 0) rows.push({ n })
    const row = rows[rows.length - 1]!
    if (ply % 2 === 0) row.w = i
    else row.b = i
  }
  const cell = (i: number | undefined) => {
    if (i === undefined) return <span />
    const mark = marks?.[i]
    const pending = pendingSan !== null && pendingSan !== undefined && i === all.length - 1
    const active = i + 1 === current
    return (
      <button
        type="button"
        aria-current={active}
        onClick={() => onSelect?.(i + 1)}
        className={cn(
          'flex items-center gap-1 rounded px-1.5 py-0.5 text-left tabular-nums hover:bg-elevated',
          active && 'bg-accent/20 font-semibold',
          pending && 'opacity-50',
        )}
      >
        {mark ? (
          <span
            title={mark.label}
            aria-label={mark.label}
            className="inline-flex size-4 items-center justify-center rounded-full text-[9px] font-bold text-black"
            style={{ backgroundColor: mark.colour }}
          >
            {mark.symbol ?? ''}
          </span>
        ) : null}
        {all[i]}
      </button>
    )
  }
  return (
    <ol ref={ref} aria-label="Moves" className={cn('max-h-80 overflow-y-auto text-sm', className)}>
      {rows.map((r) => (
        <li key={r.n} className="grid grid-cols-[2.5rem_1fr_1fr] items-center">
          <span className="text-muted tabular-nums">{r.n}.</span>
          {r.w === undefined && r.b !== undefined ? <span className="px-1.5 text-muted">…</span> : cell(r.w)}
          {cell(r.b)}
        </li>
      ))}
    </ol>
  )
}

/** First / back / forward / last buttons + arrow keys (when nothing is focused that takes typing). */
export function MoveNav({ current, total, onSelect }: { current: number; total: number; onSelect: (plies: number) => void }) {
  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return
      if (e.key === 'ArrowLeft') onSelect(Math.max(0, current - 1))
      else if (e.key === 'ArrowRight') onSelect(Math.min(total, current + 1))
      else if (e.key === 'Home') onSelect(0)
      else if (e.key === 'End') onSelect(total)
      else return
      e.preventDefault()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [current, total, onSelect])
  const btn = 'h-8 flex-1 rounded-md border border-border bg-surface text-sm hover:bg-elevated disabled:opacity-40'
  return (
    <div className="flex gap-1" role="group" aria-label="Browse moves">
      <button type="button" className={btn} disabled={current === 0} onClick={() => onSelect(0)} aria-label="First move">
        «
      </button>
      <button type="button" className={btn} disabled={current === 0} onClick={() => onSelect(current - 1)} aria-label="Previous move">
        ‹
      </button>
      <button type="button" className={btn} disabled={current >= total} onClick={() => onSelect(current + 1)} aria-label="Next move">
        ›
      </button>
      <button type="button" className={btn} disabled={current >= total} onClick={() => onSelect(total)} aria-label="Last move">
        »
      </button>
    </div>
  )
}
