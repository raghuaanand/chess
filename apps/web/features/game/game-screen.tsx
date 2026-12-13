'use client'
import * as React from 'react'
import Link from 'next/link'
import { toast } from 'sonner'
import { ArrowUpDown, Volume2, VolumeX } from 'lucide-react'
import { applyUci, replay } from '@chess/chess-core'
import { Board, Card, EmptyState, EvalBar, Input, MoveList, MoveNav, Spinner, WinProbPanel, evalLabel, useDisplayClock } from '@chess/ui'
import { formatTimeControl } from '@chess/chess-core'
import { sendCommand, useSocket } from '@/lib/socket/provider'
import { errorText } from '@/lib/error-text'
import { useGameStore } from './store'
import { useLiveGame } from './use-live-game'
import { capturedMaterial, checkSquareOf, coreState, movableNow, typedMoveToUci } from './logic'
import { displayOutcome, liveOutcome } from './live-prob'
import { PlayerCard } from './player-card'
import { GameControls } from './controls'
import { EndDialog } from './end-dialog'
import { playSound, setSoundEnabled, soundEnabled } from './sounds'
import { uuid } from '@/lib/uuid'

function useNow(ms: number): number {
  const [now, setNow] = React.useState(() => Date.now())
  React.useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), ms)
    return () => window.clearInterval(id)
  }, [ms])
  return now
}

export function GameScreen({ gameId }: { gameId: string }) {
  const { socket, connected } = useSocket()
  const { joinError, rejoin } = useLiveGame(gameId)
  const view = useGameStore((s) => s.view)
  const clock = useGameStore((s) => s.clock)
  const browsePly = useGameStore((s) => s.browsePly)
  const ev = useGameStore((s) => s.eval)
  const end = useGameStore((s) => s.end)
  const display = useDisplayClock(clock)
  const now = useNow(500)
  const [flipped, setFlipped] = React.useState(false)
  const [sound, setSound] = React.useState(false)
  const [typed, setTyped] = React.useState('')
  const turnStart = React.useRef(0)

  React.useEffect(() => setSound(soundEnabled()), [])

  const s = view?.snapshot
  const live = view ? coreState(view) : null
  const you = s?.you
  React.useEffect(() => {
    if (live && you && live.sideToMove === you) turnStart.current = performance.now()
  }, [live?.ply, you])

  const send = React.useCallback(
    async (uci: string, premove: boolean) => {
      const st = useGameStore.getState()
      const v = st.view
      if (!v) return
      const moveId = uuid()
      const ply = v.moves.length
      if (!st.playPending(uci, moveId)) return
      playSound('move')
      const res = await sendCommand(socket, 'game:move', {
        gameId,
        moveId,
        ply,
        uci,
        clientThinkMs: premove ? 0 : Math.max(0, Math.round(performance.now() - turnStart.current)),
        premove,
      })
      if (!res.ok) {
        // Roll back: the server is the truth (rule 1).
        useGameStore.getState().dropPending()
        if (res.code === 'STALE_PLY' || res.code === 'NOT_YOUR_TURN') rejoin()
        else toast.error(errorText(res.code, res.message))
      }
    },
    [socket, gameId, rejoin],
  )

  // Play a stored premove as soon as it is our turn (if it is still legal).
  React.useEffect(() => {
    if (!view?.premove || view.pending || !live || !you || live.sideToMove !== you) return
    const uci = view.premove
    useGameStore.getState().setPremove(null)
    if (applyUci(live, uci).ok) void send(uci, true)
  }, [view?.premove, view?.pending, live?.ply, you, send])

  if (joinError)
    return (
      <EmptyState title="Can't open this game">
        <p>{joinError}</p>
        <Link href="/" className="mt-3 inline-block text-accent hover:underline">
          Back home
        </Link>
      </EmptyState>
    )
  if (!s || !view || !live)
    return (
      <div className="flex items-center gap-2 text-muted">
        <Spinner /> {connected ? 'Joining game…' : 'Connecting to game server…'}
      </div>
    )

  const total = view.moves.length + (view.pending ? 1 : 0)
  const shownPly = browsePly === null ? total : Math.min(browsePly, total)
  const browsing = shownPly < total
  const sans = view.moves.map((m) => m.san)
  const allUcis = [...view.moves.map((m) => m.uci), ...(view.pending ? [view.pending.uci] : [])]
  const shownState = browsing ? replay(s.initialFen, allUcis.slice(0, shownPly)) : live
  const lastUci = shownPly > 0 ? allUcis[shownPly - 1] : undefined
  const movable = browsing ? { moves: [], premove: false } : movableNow(view)
  const orientation = (flipped ? (you === 'b' ? 'w' : 'b') : (you ?? 'w')) as 'w' | 'b'
  const top: 'w' | 'b' = orientation === 'w' ? 'b' : 'w'
  const bottom: 'w' | 'b' = orientation
  const mat = capturedMaterial(shownState.fen)
  const ended = s.status === 'ended' || s.status === 'aborted'
  const clocks = s.timeControl.kind === 'live' ? (display ?? s.remainingMs) : null
  const deltaOf = (c: 'w' | 'b') => end?.ratingChanges?.find((r) => r.userId === (c === 'w' ? s.white : s.black).userId)?.delta ?? null

  const outcome = s.evalVisible && ev ? liveOutcome(ev, s, view.moves.map((m) => m.uci), clocks) : null
  const shown = outcome ? displayOutcome(outcome, ev?.features.mate ?? null) : null

  const firstMoveLeft =
    s.firstMoveDeadline !== undefined && s.status !== 'ended' && s.status !== 'aborted' && view.moves.length < 2 && clock
      ? Math.max(0, Math.ceil((s.firstMoveDeadline - s.serverNow - (performance.now() - clock.receivedAt)) / 1000))
      : null

  const card = (c: 'w' | 'b') => (
    <PlayerCard
      player={c === 'w' ? s.white : s.black}
      colour={c}
      ms={clocks ? clocks[c] : null}
      active={!ended && live.sideToMove === c && view.moves.length >= 2}
      connected={you && c !== you ? s.opponentConnected !== false : undefined}
      captured={c === 'w' ? mat.byWhite : mat.byBlack}
      advantage={c === 'w' ? mat.diff : -mat.diff}
      ratingDelta={deltaOf(c)}
    />
  )

  const onBoardMove = (uci: string) => {
    if (movable.premove) {
      useGameStore.getState().setPremove(view.premove === uci ? null : uci)
      return
    }
    void send(uci, false)
  }

  const onTyped = (e: React.FormEvent) => {
    e.preventDefault()
    if (!you || live.sideToMove !== you) return toast.error('Not your turn')
    const uci = typedMoveToUci(live, typed)
    if (!uci) return toast.error(`"${typed}" is not a legal move`)
    setTyped('')
    void send(uci, false)
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,40rem)_1fr]">
      <div className="flex gap-2">
        {shown ? (
          <EvalBar
            whiteScore={shown.whiteBar}
            orientation={orientation}
            label={evalLabel(ev?.features.cp, ev?.features.mate)}
            className="shrink-0"
          />
        ) : null}
        <div className="min-w-0 flex-1 space-y-2">
          {card(top)}
          <Board
            fen={shownState.fen}
            orientation={orientation}
            legalMoves={movable.moves}
            movableColour={you ?? 'both'}
            onMove={you && !ended ? onBoardMove : undefined}
            lastMove={lastUci ? { from: lastUci.slice(0, 2), to: lastUci.slice(2, 4) } : null}
            checkSquare={checkSquareOf(shownState)}
            premove={view.premove ? { from: view.premove.slice(0, 2), to: view.premove.slice(2, 4) } : null}
          />
          {card(bottom)}
        </div>
      </div>

      <div className="space-y-4">
        <Card className="space-y-3">
          <div className="flex items-center justify-between text-sm text-muted">
            <span>
              {formatTimeControl(s.timeControl)} · {s.rated ? 'Rated' : 'Casual'} · {s.category}
              {you ? null : ' · Spectating'}
            </span>
            <span className="flex gap-1">
              <button
                type="button"
                className="rounded p-1 hover:bg-elevated"
                aria-label={sound ? 'Sound off' : 'Sound on'}
                onClick={() => {
                  setSoundEnabled(!sound)
                  setSound(!sound)
                }}
              >
                {sound ? <Volume2 className="size-4" /> : <VolumeX className="size-4" />}
              </button>
              <button type="button" className="rounded p-1 hover:bg-elevated" aria-label="Flip board" onClick={() => setFlipped((f) => !f)}>
                <ArrowUpDown className="size-4" />
              </button>
            </span>
          </div>
          {firstMoveLeft !== null ? (
            <p className="rounded-md bg-warning/10 p-2 text-sm text-warning" role="status">
              {live.sideToMove === you ? 'Make your first move' : 'Waiting for the first move'} · {firstMoveLeft} s
            </p>
          ) : null}
          {s.evalVisible ? (
            shown ? (
              <WinProbPanel w={shown.pct.w} d={shown.pct.d} b={shown.pct.b} />
            ) : (
              <p className="text-sm text-muted">Live win % · waiting for the engine…</p>
            )
          ) : null}
          <MoveList
            sans={sans}
            current={shownPly}
            onSelect={(p) => useGameStore.getState().browse(p >= total ? null : p)}
            pendingSan={view.pending?.san ?? null}
          />
          <MoveNav current={shownPly} total={total} onSelect={(p) => useGameStore.getState().browse(p >= total ? null : p)} />
          {browsing ? (
            <button type="button" className="text-sm text-accent hover:underline" onClick={() => useGameStore.getState().browse(null)}>
              Back to the live position
            </button>
          ) : null}
          {you && !ended ? (
            <form onSubmit={onTyped} className="flex gap-2">
              <Input
                value={typed}
                onChange={(e) => setTyped(e.target.value)}
                placeholder="Type a move (e4, Nf3, e2e4)"
                aria-label="Type a move"
                autoComplete="off"
              />
            </form>
          ) : null}
          <GameControls s={s} now={now} />
        </Card>
        <EndDialog s={s} />
      </div>
    </div>
  )
}
