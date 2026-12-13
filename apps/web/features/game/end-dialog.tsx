'use client'
import * as React from 'react'
import Link from 'next/link'
import { Button, Dialog, DialogContent, Spinner, buttonVariants, cn } from '@chess/ui'
import type { GameState } from '@chess/protocol'
import { RESULT_TEXT, resultHeadline } from './logic'
import { useGameStore } from './store'
import { RematchControls } from './controls'

/** Is a review stored? (GET returns 200 with the review, 202 while queued / running.) */
function useReviewExists(gameId: string, ended: boolean): boolean {
  const ready = useGameStore((s) => s.reviewReady)
  const [exists, setExists] = React.useState(false)
  React.useEffect(() => {
    if (!ended || ready || exists) return
    let stop = false
    const check = async () => {
      const r = await fetch(`/api/games/${gameId}/review`, { method: 'HEAD' }).catch(() => null)
      if (!stop && r?.status === 200) setExists(true)
    }
    void check()
    const id = window.setInterval(check, 5_000)
    return () => {
      stop = true
      window.clearInterval(id)
    }
  }, [gameId, ended, ready, exists])
  return ready || exists
}

export function EndDialog({ s }: { s: GameState }) {
  const end = useGameStore((st) => st.end)
  const [open, setOpen] = React.useState(false)
  const shown = React.useRef(false)
  const ended = s.status === 'ended' || s.status === 'aborted'
  const reviewReady = useReviewExists(s.gameId, s.status === 'ended')
  // Open once when the game ends while we watch (`end` is set by the game:end fact).
  React.useEffect(() => {
    if (end?.live && !shown.current) {
      shown.current = true
      setOpen(true)
    }
  }, [end])
  if (!ended) return null
  const result = end?.result ?? s.result
  const termination = end?.termination ?? s.termination
  const headline = s.status === 'aborted' ? 'Game aborted' : resultHeadline(result, s.you)
  const changes = end?.ratingChanges ?? []
  const nameOf = (userId: string) => (s.white.userId === userId ? s.white.username : s.black.username)
  const body = (
    <div className="space-y-4" data-testid="game-result">
      <p className="text-sm text-muted">
        {result && result !== '*' ? `${result} · ` : ''}
        {termination ? RESULT_TEXT[termination] ?? termination : ''}
      </p>
      {changes.length ? (
        <ul className="space-y-1 text-sm">
          {changes.map((c) => (
            <li key={c.userId} className="flex justify-between tabular-nums">
              <span>{nameOf(c.userId)}</span>
              <span>
                {c.before} → <span className="font-semibold">{c.after}</span>{' '}
                <span className={c.delta >= 0 ? 'text-success' : 'text-danger'}>
                  ({c.delta >= 0 ? '+' : ''}
                  {c.delta})
                </span>
                {c.provisional ? <span className="text-muted"> ?</span> : null}
              </span>
            </li>
          ))}
        </ul>
      ) : null}
      <div className="flex flex-wrap gap-2">
        {s.status === 'ended' ? (
          reviewReady ? (
            <Link href={`/review/${s.gameId}`} className={buttonVariants()} data-testid="review-link">
              Review game
            </Link>
          ) : (
            <Button disabled>
              <Spinner className="size-4" /> Review analysing…
            </Button>
          )
        ) : null}
        <RematchControls s={s} />
      </div>
    </div>
  )
  return (
    <>
      <div className={cn('rounded-lg border border-border bg-surface p-4')}>
        <p className="text-lg font-semibold" data-testid="result-headline">
          {headline}
        </p>
        <div className="mt-2">{body}</div>
      </div>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent title={headline}>{body}</DialogContent>
      </Dialog>
    </>
  )
}
