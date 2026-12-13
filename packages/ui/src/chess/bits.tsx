import * as React from 'react'
import { cn } from '../lib/cn'

export type Presence = 'online' | 'playing' | 'offline'

const PRESENCE_LABEL: Record<Presence, string> = { online: 'Online', playing: 'Playing', offline: 'Offline' }

/** Presence dot with a text label for screen readers and a tooltip (never colour alone). */
export function PresenceDot({ status, className }: { status: Presence; className?: string }) {
  return (
    <span className={cn('inline-flex items-center', className)} title={PRESENCE_LABEL[status]}>
      <span
        aria-hidden
        className={cn(
          'inline-block size-2.5 rounded-full',
          status === 'online' && 'bg-success',
          status === 'playing' && 'bg-warning',
          status === 'offline' && 'border border-muted bg-transparent',
        )}
      />
      <span className="sr-only">{PRESENCE_LABEL[status]}</span>
    </span>
  )
}

/** Rating with "?" while provisional (fewer than 5 rated games in the category). */
export function RatingChip({ rating, provisional, className }: { rating: number | null; provisional?: boolean; className?: string }) {
  if (rating === null) return <span className={cn('text-muted', className)}>—</span>
  return (
    <span
      className={cn('tabular-nums', className)}
      title={provisional ? 'Provisional: fewer than 5 rated games in this category' : undefined}
    >
      {rating}
      {provisional ? <span className="text-muted">?</span> : null}
    </span>
  )
}

export function Spinner({ className }: { className?: string }) {
  return <span aria-hidden className={cn('inline-block size-4 animate-spin rounded-full border-2 border-muted border-t-transparent', className)} />
}

export function EmptyState({ title, children }: { title: string; children?: React.ReactNode }) {
  return (
    <div className="rounded-lg border border-dashed border-border p-8 text-center">
      <p className="font-medium">{title}</p>
      {children ? <div className="mt-2 text-sm text-muted">{children}</div> : null}
    </div>
  )
}
