'use client'
import * as React from 'react'
import { usePathname, useRouter } from 'next/navigation'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { toast } from 'sonner'
import { Avatar, Button, MOTION, RatingChip } from '@chess/ui'
import { categoryOf, formatTimeControl } from '@chess/chess-core'
import { ratingChangePreview } from '@chess/rating'
import type { ChallengeView } from '@chess/protocol'
import { useSocket, sendCommand } from '@/lib/socket/provider'
import { errorText } from '@/lib/error-text'
import { useMe } from '@/lib/use-me'
import { useChallengeStore } from './store'

const COLOUR_TEXT = { w: 'You play Black', b: 'You play White', random: 'Random colours' } as const

function useCountdown(expiresAt: number): number {
  const [now, setNow] = React.useState(() => Date.now())
  React.useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 250)
    return () => window.clearInterval(id)
  }, [])
  return Math.max(0, expiresAt - now)
}

function CountdownRing({ msLeft, totalMs }: { msLeft: number; totalMs: number }) {
  const r = 9
  const c = 2 * Math.PI * r
  const frac = totalMs > 0 ? msLeft / totalMs : 0
  return (
    <span className="inline-flex items-center gap-1 text-xs tabular-nums text-muted" aria-label={`${Math.ceil(msLeft / 1000)} seconds left`}>
      <svg width="22" height="22" viewBox="0 0 22 22" aria-hidden>
        <circle cx="11" cy="11" r={r} fill="none" stroke="var(--border)" strokeWidth="2.5" />
        <circle
          cx="11"
          cy="11"
          r={r}
          fill="none"
          stroke="var(--accent)"
          strokeWidth="2.5"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - frac)}
          transform="rotate(-90 11 11)"
        />
      </svg>
      {Math.ceil(msLeft / 1000)}s
    </span>
  )
}

function ChallengeCard({ c }: { c: ChallengeView }) {
  const { socket } = useSocket()
  const router = useRouter()
  const me = useMe()
  const [busy, setBusy] = React.useState<'accept' | 'decline' | null>(null)
  const msLeft = useCountdown(c.expiresAt)
  const category = categoryOf(c.timeControl)
  const mine = me.data?.ratings.find((r) => r.category === category)
  const preview =
    c.rated && mine
      ? ratingChangePreview(
          { rating: mine.rating, rd: mine.rd, gamesPlayed: mine.gamesPlayed },
          // Exact when the server sends the challenger's RD; older servers: approximate from the provisional flag.
          {
            rating: c.from.rating,
            rd: c.from.rd ?? (c.from.provisional ? 250 : 80),
            gamesPlayed: c.from.provisional ? 0 : 5,
          },
        )
      : null

  React.useEffect(() => {
    if (msLeft === 0) useChallengeStore.getState().removeIncoming(c.challengeId)
  }, [msLeft, c.challengeId])

  const answer = async (accept: boolean) => {
    setBusy(accept ? 'accept' : 'decline')
    const res = accept
      ? await sendCommand(socket, 'challenge:accept', { challengeId: c.challengeId })
      : await sendCommand(socket, 'challenge:decline', { challengeId: c.challengeId, reason: 'generic' })
    setBusy(null)
    useChallengeStore.getState().removeIncoming(c.challengeId)
    if (!res.ok) return toast.error(errorText(res.code, res.message))
    if (accept && 'gameId' in res) router.push(`/game/${res.gameId}`)
  }

  return (
    <div className="w-80 rounded-lg border border-border bg-elevated p-4 shadow-2" role="alertdialog" aria-label={`Challenge from ${c.from.username}`}>
      <div className="flex items-center gap-3">
        <Avatar name={c.from.username} />
        <div className="min-w-0 flex-1">
          <div className="truncate font-semibold">{c.from.username}</div>
          <div className="text-sm text-muted">
            <RatingChip rating={c.from.rating} provisional={c.from.provisional} /> · {category}
          </div>
        </div>
        <CountdownRing msLeft={msLeft} totalMs={c.expiresAt - c.createdAt} />
      </div>
      <p className="mt-2 text-sm">
        <span className="font-medium tabular-nums">{formatTimeControl(c.timeControl)}</span> · {c.rated ? 'Rated' : 'Casual'} ·{' '}
        {COLOUR_TEXT[c.colour]}
      </p>
      {c.evalOptIn ? (
        <p className="mt-1 text-xs font-medium text-accent">Live win % ON for both players (accepting agrees to it)</p>
      ) : null}
      {preview ? (
        <p className="mt-1 text-xs text-muted tabular-nums">
          ≈ win <span className="text-success">+{preview.win}</span> · draw {preview.draw >= 0 ? '+' : ''}
          {preview.draw} · loss <span className="text-danger">{preview.loss}</span>
        </p>
      ) : null}
      <div className="mt-3 flex gap-2">
        <Button variant="secondary" className="flex-1" disabled={busy !== null} onClick={() => answer(false)}>
          Decline
        </Button>
        <Button className="flex-1" disabled={busy !== null} onClick={() => answer(true)} autoFocus={!isTyping()}>
          {busy === 'accept' ? 'Joining…' : 'Accept'}
        </Button>
      </div>
    </div>
  )
}

function isTyping(): boolean {
  if (typeof document === 'undefined') return false
  const el = document.activeElement
  return el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement || (el instanceof HTMLElement && el.isContentEditable)
}

/** Top-right stack of incoming challenges on every page (spec 02). On a game board it shrinks to a badge. */
export function ChallengePopup() {
  const incoming = useChallengeStore((s) => s.incoming)
  const pathname = usePathname()
  const reduce = useReducedMotion()
  const [expanded, setExpanded] = React.useState(false)
  const onBoard = pathname.startsWith('/game/') && !expanded

  if (incoming.length === 0) return null
  if (onBoard) {
    return (
      <button
        type="button"
        onClick={() => setExpanded(true)}
        className="fixed right-4 top-16 z-50 rounded-full bg-accent px-3 py-1 text-sm font-medium text-accent-contrast shadow-2"
      >
        {incoming.length} challenge{incoming.length > 1 ? 's' : ''}
      </button>
    )
  }
  const visible = incoming.slice(0, 3)
  return (
    <div className="fixed right-4 top-16 z-50 flex flex-col gap-2" aria-live="polite">
      <AnimatePresence initial={false}>
        {visible.map((c) => (
          <motion.div
            key={c.challengeId}
            initial={reduce ? { opacity: 0 } : { opacity: 0, x: 40 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: reduce ? 0 : 40 }}
            transition={reduce ? { duration: 0.1 } : MOTION.popupSpring}
          >
            <ChallengeCard c={c} />
          </motion.div>
        ))}
      </AnimatePresence>
      {incoming.length > 3 ? <p className="text-right text-xs text-muted">+{incoming.length - 3} more</p> : null}
    </div>
  )
}
