'use client'
import * as React from 'react'
import { Bullet, Flame, Timer, CalendarDays } from './icons'
import {
  PRESETS,
  categoryOf,
  formatTimeControl,
  isAllowedTimeControl,
  timeControlId,
  type Category,
  type TimeControl,
} from '@chess/chess-core'
import { cn } from '../lib/cn'

const GROUPS: { category: Category; label: string; Icon: React.ComponentType<{ className?: string }> }[] = [
  { category: 'bullet', label: 'Bullet', Icon: Bullet },
  { category: 'blitz', label: 'Blitz', Icon: Flame },
  { category: 'rapid', label: 'Rapid', Icon: Timer },
  { category: 'daily', label: 'Daily', Icon: CalendarDays },
]

export function TimeControlPicker({
  value,
  onChange,
  className,
}: {
  value: TimeControl
  onChange: (tc: TimeControl) => void
  className?: string
}) {
  const [showMore, setShowMore] = React.useState(false)
  const [custom, setCustom] = React.useState({ minutes: 5, increment: 3 })
  const selectedId = timeControlId(value)
  const customTc: TimeControl = { kind: 'live', baseMs: custom.minutes * 60_000, incrementMs: custom.increment * 1000 }
  const customValid = isAllowedTimeControl(customTc)

  return (
    <div className={cn('space-y-4', className)}>
      {GROUPS.map(({ category, label, Icon }) => {
        const presets = PRESETS.filter((p) => categoryOf(p.tc) === category && (showMore || p.group === 'main'))
        if (presets.length === 0) return null
        return (
          <div key={category}>
            <div className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted">
              <Icon className="size-3.5" />
              {label}
            </div>
            <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label={`${label} time controls`}>
              {presets.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  role="radio"
                  aria-checked={selectedId === p.id}
                  onClick={() => onChange(p.tc)}
                  className={cn(
                    'h-10 rounded-md border text-sm font-medium tabular-nums transition-colors focus-visible:outline-2 focus-visible:outline-focus-ring',
                    selectedId === p.id ? 'border-accent bg-accent/15 text-text' : 'border-border bg-surface text-muted hover:text-text',
                  )}
                >
                  {formatTimeControl(p.tc)}
                </button>
              ))}
            </div>
          </div>
        )
      })}
      <button type="button" className="text-sm text-accent hover:underline" onClick={() => setShowMore((s) => !s)}>
        {showMore ? 'Fewer time controls' : 'More time controls'}
      </button>
      {showMore ? (
        <div className="flex flex-wrap items-end gap-3 rounded-md border border-border p-3">
          <label className="text-sm">
            <span className="block text-muted">Minutes</span>
            <input
              type="number"
              min={1}
              max={180}
              value={custom.minutes}
              onChange={(e) => setCustom((c) => ({ ...c, minutes: Number(e.target.value) }))}
              className="mt-1 h-9 w-20 rounded-md border border-border bg-surface px-2 tabular-nums"
            />
          </label>
          <label className="text-sm">
            <span className="block text-muted">Increment (s)</span>
            <input
              type="number"
              min={0}
              max={60}
              value={custom.increment}
              onChange={(e) => setCustom((c) => ({ ...c, increment: Number(e.target.value) }))}
              className="mt-1 h-9 w-20 rounded-md border border-border bg-surface px-2 tabular-nums"
            />
          </label>
          <button
            type="button"
            disabled={!customValid}
            onClick={() => onChange(customTc)}
            className="h-9 rounded-md border border-border px-3 text-sm hover:bg-elevated disabled:opacity-50"
          >
            Use {customValid ? formatTimeControl(customTc) : 'custom'}
          </button>
        </div>
      ) : null}
    </div>
  )
}
