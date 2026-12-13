'use client'
import * as React from 'react'
import Link from 'next/link'
import { toast } from 'sonner'
import { Flag, Lightbulb, Undo2 } from 'lucide-react'
import { applyUci, gameEnd, legalMoves, replay } from '@chess/chess-core'
import type { CommandAckData, FactPayload } from '@chess/protocol'
import { Badge, Board, Button, Card, CardTitle, EmptyState, MoveList, MoveNav, Spinner, buttonVariants } from '@chess/ui'
import { sendCommand, useSocket } from '@/lib/socket/provider'
import { errorText } from '@/lib/error-text'
import { checkSquareOf } from '@/features/game/logic'
import { LEVEL_LABELS } from './options'

type Joined = CommandAckData<'practice:join'>
type State = {
  initialFen: string
  moves: { uci: string; san: string }[]
  colour: 'w' | 'b'
  level: number
  mode: 'free' | 'replay'
  onBook: boolean | null
  deviation: { ply: number; realSan: string } | null
  end: { result: string; termination: string; gameId: string | null } | null
}

function fromJoin(j: Joined): State {
  const sans = j.sans ?? replay(j.initialFen, j.moves).sans
  return {
    initialFen: j.initialFen,
    moves: j.moves.map((uci, i) => ({ uci, san: sans[i] ?? uci })),
    colour: j.colour ?? 'w',
    level: j.level,
    mode: j.mode ?? 'free',
    onBook: j.onBook ?? null,
    deviation: j.deviation ?? null,
    end: j.status === 'ended' && j.result ? { result: j.result, termination: j.termination ?? '', gameId: j.practiceId } : null,
  }
}

export function PracticePlayScreen({ practiceId }: { practiceId: string }) {
  const { socket, connected } = useSocket()
  const [st, setSt] = React.useState<State | null>(null)
  const [error, setError] = React.useState<string | null>(null)
  const [browse, setBrowse] = React.useState<number | null>(null)
  const [hint, setHint] = React.useState<string | null>(null)
  const [assisted, setAssisted] = React.useState(false)
  const [thinking, setThinking] = React.useState(false)

  const join = React.useCallback(async () => {
    const r = await sendCommand(socket, 'practice:join', { practiceId })
    if (!r.ok) return setError(errorText(r.code, r.message))
    setSt(fromJoin(r))
  }, [socket, practiceId])

  React.useEffect(() => {
    if (connected) void join()
  }, [connected, join])

  React.useEffect(() => {
    if (!socket) return
    const onMoved = (f: FactPayload<'practice:moved'>) => {
      if (f.practiceId !== practiceId) return
      setSt((s) => {
        if (!s) return s
        const moves = s.moves.slice(0, f.ply)
        if (f.ply > s.moves.length) {
          void join() // missed a move: resync
          return s
        }
        moves.push({ uci: f.uci, san: f.san })
        if (f.deviation) toast(`You left the game at move ${Math.floor(f.deviation.ply / 2) + 1} (real: ${f.deviation.realSan})`)
        return {
          ...s,
          moves,
          onBook: f.onBook ?? s.onBook,
          deviation: f.deviation ?? s.deviation,
        }
      })
      setHint(null)
    }
    const onEnd = (f: FactPayload<'practice:end'>) => {
      if (f.practiceId !== practiceId) return
      setSt((s) => (s ? { ...s, end: { result: f.result, termination: f.termination, gameId: f.gameId } } : s))
    }
    socket.on('practice:moved', onMoved)
    socket.on('practice:end', onEnd)
    return () => {
      socket.off('practice:moved', onMoved)
      socket.off('practice:end', onEnd)
    }
  }, [socket, practiceId, join])

  const pos = React.useMemo(() => (st ? replay(st.initialFen, st.moves.map((m) => m.uci)) : null), [st])
  // The computer is thinking whenever it is its turn and the game is on.
  React.useEffect(() => {
    setThinking(Boolean(st && pos && !st.end && pos.sideToMove !== st.colour && !gameEnd(pos)))
  }, [st, pos])

  if (error)
    return (
      <EmptyState title="Can't open this practice session">
        <p>{error}</p>
        <Link href="/practice" className="mt-3 inline-block text-accent hover:underline">
          Start a new one
        </Link>
      </EmptyState>
    )
  if (!st || !pos)
    return (
      <div className="flex items-center gap-2 text-muted">
        <Spinner /> Loading practice…
      </div>
    )

  const total = st.moves.length
  const shown = browse === null ? total : Math.min(browse, total)
  const browsing = shown < total
  const shownPos = browsing ? replay(st.initialFen, st.moves.slice(0, shown).map((m) => m.uci)) : pos
  const myTurn = !st.end && pos.sideToMove === st.colour && !browsing
  const last = shown > 0 ? st.moves[shown - 1]!.uci : null

  const move = async (uci: string) => {
    const r = applyUci(pos, uci)
    if (!r.ok) return
    const ply = total
    setSt({ ...st, moves: [...st.moves, { uci, san: r.move.san }] })
    setHint(null)
    const ack = await sendCommand(socket, 'practice:move', { practiceId, ply, uci })
    if (!ack.ok) {
      toast.error(errorText(ack.code, ack.message))
      void join()
    }
  }
  const takeback = async () => {
    const r = await sendCommand(socket, 'practice:takeback', { practiceId })
    if (!r.ok) return toast.error(errorText(r.code, r.message))
    setSt((s) => (s ? { ...s, moves: s.moves.slice(0, r.ply) } : s))
    setBrowse(null)
  }
  const askHint = async () => {
    const r = await sendCommand(socket, 'practice:hint', { practiceId }, 15_000)
    if (!r.ok) return toast.error(errorText(r.code, r.message))
    setHint(r.uci)
    setAssisted(true)
  }
  const resign = async () => {
    const r = await sendCommand(socket, 'practice:resign', { practiceId })
    if (!r.ok) toast.error(errorText(r.code, r.message))
  }

  const youWon = st.end && ((st.end.result === '1-0' && st.colour === 'w') || (st.end.result === '0-1' && st.colour === 'b'))
  const headline = !st.end ? null : st.end.result === '1/2-1/2' ? 'Draw' : youWon ? 'You won' : 'The computer won'

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,40rem)_1fr]">
      <div className="space-y-2">
        <div className="flex items-center justify-between text-sm">
          <span className="font-medium">
            Computer · level {st.level} <span className="text-muted">({LEVEL_LABELS[st.level]})</span>
          </span>
          {thinking ? (
            <span className="flex items-center gap-1 text-muted">
              <Spinner className="size-3" /> thinking…
            </span>
          ) : null}
        </div>
        <Board
          fen={shownPos.fen}
          orientation={st.colour}
          legalMoves={myTurn ? legalMoves(pos) : []}
          movableColour={st.colour}
          onMove={myTurn ? (u) => void move(u) : undefined}
          lastMove={last ? { from: last.slice(0, 2), to: last.slice(2, 4) } : null}
          checkSquare={checkSquareOf(shownPos)}
          arrows={hint && !browsing ? [{ from: hint.slice(0, 2), to: hint.slice(2, 4) }] : []}
          id="practice-board"
        />
        <div className="text-sm font-medium">You</div>
      </div>
      <div className="space-y-4">
        <Card className="space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <CardTitle className="flex-1">Practice</CardTitle>
            {st.mode === 'replay' ? (
              st.onBook ? (
                <Badge tone="success">On the real game</Badge>
              ) : (
                <Badge tone="warning">Off book</Badge>
              )
            ) : (
              <Badge>Free play</Badge>
            )}
            {assisted ? <Badge tone="accent">Assisted</Badge> : null}
          </div>
          {st.deviation ? (
            <p className="text-sm text-muted">
              You left the game at move {Math.floor(st.deviation.ply / 2) + 1} (real: {st.deviation.realSan}). The computer now plays at the
              real player&apos;s strength.
            </p>
          ) : null}
          <MoveList sans={st.moves.map((m) => m.san)} current={shown} onSelect={(p) => setBrowse(p >= total ? null : p)} />
          <MoveNav current={shown} total={total} onSelect={(p) => setBrowse(p >= total ? null : p)} />
          {!st.end ? (
            <div className="flex flex-wrap gap-2">
              <Button variant="secondary" size="sm" onClick={takeback} disabled={total === 0 || thinking}>
                <Undo2 /> Takeback
              </Button>
              <Button variant="secondary" size="sm" onClick={askHint} disabled={!myTurn}>
                <Lightbulb /> Hint
              </Button>
              <Button variant="secondary" size="sm" onClick={resign}>
                <Flag /> Resign
              </Button>
            </div>
          ) : null}
        </Card>
        {st.end ? (
          <Card className="space-y-3" data-testid="practice-result">
            <CardTitle>{headline}</CardTitle>
            <p className="text-sm text-muted">
              {st.end.result} · {st.end.termination}
            </p>
            <div className="flex gap-2">
              {st.end.gameId ? (
                <Link href={`/review/${st.end.gameId}`} className={buttonVariants()}>
                  Review
                </Link>
              ) : null}
              <Link href="/practice" className={buttonVariants({ variant: 'secondary' })}>
                New practice
              </Link>
            </div>
          </Card>
        ) : null}
      </div>
    </div>
  )
}
