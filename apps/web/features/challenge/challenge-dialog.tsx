'use client'
import * as React from 'react'
import { toast } from 'sonner'
import { Swords } from 'lucide-react'
import { Button, Dialog, DialogContent, DialogTrigger, Switch, TimeControlPicker, cn, type ButtonProps } from '@chess/ui'
import { formatTimeControl } from '@chess/chess-core'
import type { TimeControl } from '@chess/protocol'
import { useSocket, sendCommand } from '@/lib/socket/provider'
import { errorText, DECLINE_TEXT } from '@/lib/error-text'
import { useChallengeStore } from './store'

type ColourPick = 'w' | 'random' | 'b'
const COLOURS: { v: ColourPick; label: string }[] = [
  { v: 'w', label: 'White' },
  { v: 'random', label: 'Random' },
  { v: 'b', label: 'Black' },
]

const DEFAULT_TC: TimeControl = { kind: 'live', baseMs: 5 * 60_000, incrementMs: 0 }

/** "Challenge" button + dialog: time control, colour, rated → `challenge:create`, then a waiting card. */
export function ChallengeButton({
  user,
  variant = 'primary',
  size = 'md',
}: {
  user: { userId: string; username: string }
  variant?: ButtonProps['variant']
  size?: ButtonProps['size']
}) {
  const [open, setOpen] = React.useState(false)
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant={variant} size={size}>
          <Swords /> Challenge
        </Button>
      </DialogTrigger>
      <DialogContent title={`Challenge ${user.username}`} description="Pick a time control. They'll get a pop-up to accept.">
        <ChallengeForm user={user} onDone={() => setOpen(false)} />
      </DialogContent>
    </Dialog>
  )
}

function ChallengeForm({ user, onDone }: { user: { userId: string; username: string }; onDone: () => void }) {
  const { socket, connected } = useSocket()
  const [tc, setTc] = React.useState<TimeControl>(DEFAULT_TC)
  const [colour, setColour] = React.useState<ColourPick>('random')
  const [rated, setRated] = React.useState(true)
  const [evalOptIn, setEvalOptIn] = React.useState(false)
  const [sending, setSending] = React.useState(false)
  const outgoing = useChallengeStore((s) => s.outgoing)
  const mine = outgoing?.toUserId === user.userId ? outgoing : null

  const send = async () => {
    setSending(true)
    const res = await sendCommand(socket, 'challenge:create', {
      toUserId: user.userId,
      timeControl: tc,
      colour,
      rated: rated && !evalOptIn,
      ...(evalOptIn ? { evalOptIn: true } : {}),
    })
    setSending(false)
    if (!res.ok) return toast.error(errorText(res.code, res.message))
    useChallengeStore.getState().setOutgoing({
      challengeId: res.challengeId,
      toUserId: user.userId,
      toUsername: user.username,
      expiresAt: res.expiresAt,
      status: 'pending',
    })
  }

  const cancel = async () => {
    if (!mine) return
    const res = await sendCommand(socket, 'challenge:cancel', { challengeId: mine.challengeId })
    if (!res.ok) toast.error(errorText(res.code, res.message))
    useChallengeStore.getState().setOutgoing(null)
  }

  if (mine) return <Waiting o={mine} onCancel={cancel} onClose={onDone} />

  return (
    <div className="space-y-5">
      <TimeControlPicker value={tc} onChange={setTc} />
      <div>
        <div className="mb-1.5 text-sm font-medium">I play</div>
        <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label="Colour">
          {COLOURS.map((c) => (
            <button
              key={c.v}
              type="button"
              role="radio"
              aria-checked={colour === c.v}
              onClick={() => setColour(c.v)}
              className={cn(
                'h-10 rounded-md border text-sm',
                colour === c.v ? 'border-accent bg-accent/15' : 'border-border bg-surface text-muted hover:text-text',
              )}
            >
              {c.label}
            </button>
          ))}
        </div>
      </div>
      <label className="flex items-center justify-between gap-3 text-sm">
        <span>
          <span className="font-medium">Rated</span>
          <span className="block text-muted">Rated games change both ratings.</span>
        </span>
        <Switch
          checked={rated && !evalOptIn}
          disabled={evalOptIn}
          onCheckedChange={setRated}
          aria-label="Rated"
        />
      </label>
      <label className="flex items-center justify-between gap-3 text-sm">
        <span>
          <span className="font-medium">Live win %</span>
          <span className="block text-muted">Both of you see who is winning during the game. Makes the game casual.</span>
        </span>
        <Switch
          checked={evalOptIn}
          onCheckedChange={(on: boolean) => {
            setEvalOptIn(on)
            if (on) setRated(false)
          }}
          aria-label="Live win percentage"
        />
      </label>
      <Button className="w-full" size="lg" disabled={!connected || sending} onClick={send}>
        {sending ? 'Sending…' : connected ? `Send challenge · ${formatTimeControl(tc)}` : 'Connecting to game server…'}
      </Button>
    </div>
  )
}

function Waiting({
  o,
  onCancel,
  onClose,
}: {
  o: NonNullable<ReturnType<typeof useChallengeStore.getState>['outgoing']>
  onCancel: () => void
  onClose: () => void
}) {
  const [now, setNow] = React.useState(() => Date.now())
  React.useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 500)
    return () => window.clearInterval(id)
  }, [])
  const left = Math.max(0, Math.ceil((o.expiresAt - now) / 1000))
  if (o.status === 'declined' || o.status === 'expired' || o.status === 'cancelled') {
    return (
      <div className="space-y-4 text-center">
        <p>
          {o.status === 'declined'
            ? `${o.toUsername} ${DECLINE_TEXT[o.reason ?? 'generic'] ?? DECLINE_TEXT['generic']}`
            : o.status === 'expired'
              ? 'The challenge expired.'
              : 'Challenge cancelled.'}
        </p>
        <Button
          variant="secondary"
          onClick={() => {
            useChallengeStore.getState().setOutgoing(null)
            onClose()
          }}
        >
          Close
        </Button>
      </div>
    )
  }
  return (
    <div className="space-y-4 text-center" aria-live="polite">
      <p>
        Waiting for <span className="font-semibold">{o.toUsername}</span>… <span className="tabular-nums text-muted">{left}s</span>
      </p>
      <Button variant="secondary" onClick={onCancel}>
        Cancel challenge
      </Button>
    </div>
  )
}
