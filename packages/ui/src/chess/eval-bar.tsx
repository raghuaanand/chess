'use client'
import * as React from 'react'
import { cn } from '../lib/cn'

/**
 * Vertical eval bar. `whiteScore` is White's expected score in [0, 1] (win + draw/2).
 * `label` is the short text shown at the leading side (e.g. "+1.2" or "M3").
 */
export function EvalBar({
  whiteScore,
  orientation = 'w',
  label,
  className,
}: {
  whiteScore: number
  orientation?: 'w' | 'b'
  label?: string
  className?: string
}) {
  const pct = Math.round(Math.min(1, Math.max(0, whiteScore)) * 1000) / 10
  const whiteOnBottom = orientation === 'w'
  return (
    <div
      role="meter"
      aria-label="Evaluation"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={pct}
      aria-valuetext={label ?? `${pct}% for White`}
      className={cn('relative w-5 overflow-hidden rounded-sm bg-[var(--eval-black)]', className)}
    >
      <div
        className="absolute inset-x-0 bg-[var(--eval-white)] transition-[height] duration-[var(--dur-bar)] ease-[var(--ease-bar)]"
        style={{ height: `${pct}%`, [whiteOnBottom ? 'bottom' : 'top']: 0 }}
      />
      {label ? (
        <span
          className={cn(
            'absolute inset-x-0 text-center text-[10px] font-semibold tabular-nums',
            pct >= 50 ? 'text-[var(--eval-black)]' : 'text-[var(--eval-white)]',
          )}
          style={pct >= 50 === whiteOnBottom ? { bottom: 2 } : { top: 2 }}
        >
          {label}
        </span>
      ) : null}
    </div>
  )
}

/** "White 62 % · Draw 21 % · Black 17 %" with a stacked bar. Percents must already sum to 100. */
export function WinProbPanel({ w, d, b, className, note }: { w: number; d: number; b: number; className?: string; note?: string }) {
  return (
    <div className={cn('space-y-1.5', className)} aria-label="Win probability">
      <div className="flex h-2.5 overflow-hidden rounded-full" aria-hidden>
        <div className="bg-[var(--eval-white)] transition-[width] duration-[var(--dur-bar)]" style={{ width: `${w}%` }} />
        <div className="bg-[var(--eval-draw)] transition-[width] duration-[var(--dur-bar)]" style={{ width: `${d}%` }} />
        <div className="bg-[var(--eval-black)] ring-1 ring-border transition-[width] duration-[var(--dur-bar)]" style={{ width: `${b}%` }} />
      </div>
      <p className="text-sm tabular-nums" data-testid="win-prob">
        White <span className="font-semibold">{w} %</span> · Draw <span className="font-semibold">{d} %</span> · Black{' '}
        <span className="font-semibold">{b} %</span>
      </p>
      {note ? <p className="text-xs text-muted">{note}</p> : null}
    </div>
  )
}

/** Short eval label from White's point of view. */
export function evalLabel(cp: number | null | undefined, mate: number | null | undefined): string {
  if (mate !== null && mate !== undefined) return `${mate > 0 ? '' : '-'}M${Math.abs(mate)}`
  if (cp === null || cp === undefined) return ''
  const v = cp / 100
  return `${v > 0 ? '+' : ''}${v.toFixed(1)}`
}
