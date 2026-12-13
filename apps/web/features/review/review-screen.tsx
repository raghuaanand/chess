'use client'
import * as React from 'react'
import Link from 'next/link'
import { toast } from 'sonner'
import { RotateCcw } from 'lucide-react'
import { legalMoves, replay } from '@chess/chess-core'
import { judgeRetry, type EngineLine, type RetryVerdict } from '@chess/review'
import type { ReviewBody } from '@chess/protocol'
import { Board, Button, CLASS_ORDER, CLASS_STYLE, Card, CardTitle, MoveList, MoveNav, Spinner, type BoardArrow, type MoveMark } from '@chess/ui'
import { useSocket } from '@/lib/socket/provider'
import { EvalGraph } from './eval-graph'

export type ReviewGameInfo = {
  gameId: string
  white: { name: string; rating: number | null }
  black: { name: string; rating: number | null }
  result: string | null
  termination: string | null
  initialFen: string
  moves: { uci: string; san: string }[]
  you: 'w' | 'b' | null
  source: string
}

type Pending = { status: string; done?: number; total?: number }

const KEY_TEXT: Record<string, string> = {
  brilliant: 'Brilliant move',
  'missed-win': 'Missed win',
  blunder: 'Blunder',
  'turning-point': 'Turning point',
}

/** Keeps the review up to date: polls while analysing, and reloads on `review:ready`. */
function useReview(gameId: string, initial: ReviewBody | null) {
  const { socket } = useSocket()
  const [review, setReview] = React.useState<ReviewBody | null>(initial)
  const [pending, setPending] = React.useState<Pending | null>(initial ? null : { status: 'queued' })
  const load = React.useCallback(async () => {
    const r = await fetch(`/api/games/${gameId}/review`, { cache: 'no-store' }).catch(() => null)
    if (!r) return
    if (r.status === 200) {
      setReview((await r.json()) as ReviewBody)
      setPending(null)
    } else if (r.status === 202) setPending((await r.json()) as Pending)
  }, [gameId])
  React.useEffect(() => {
    if (review) return
    void load()
    const id = window.setInterval(load, 3000)
    return () => window.clearInterval(id)
  }, [review, load])
  React.useEffect(() => {
    if (!socket) return
    const onReady = (f: { gameId: string }) => f.gameId === gameId && void load()
    const onProgress = (f: { gameId: string; done: number; total: number }) =>
      f.gameId === gameId && setPending({ status: 'in_progress', done: f.done, total: f.total })
    socket.on('review:ready', onReady)
    socket.on('review:progress', onProgress)
    return () => {
      socket.off('review:ready', onReady)
      socket.off('review:progress', onProgress)
    }
  }, [socket, gameId, load])
  const request = async () => {
    const r = await fetch(`/api/games/${gameId}/review`, { method: 'POST' })
    if (r.status === 202) setPending({ status: 'queued' })
    else toast.error('Could not start the review')
  }
  return { review, pending, request }
}

export function ReviewScreen({ game, initial }: { game: ReviewGameInfo; initial: ReviewBody | null }) {
  const { review, pending, request } = useReview(game.gameId, initial)
  const [ply, setPly] = React.useState(0)
  const [flipped, setFlipped] = React.useState(game.you === 'b')
  const [retry, setRetry] = React.useState<{ index: number; verdict: RetryVerdict | null; tried: string | null } | null>(null)
  const total = game.moves.length
  const ucis = game.moves.map((m) => m.uci)
  const pos = React.useMemo(() => replay(game.initialFen, ucis.slice(0, ply)), [game.initialFen, ply])

  const select = (p: number) => {
    setRetry(null)
    setPly(Math.max(0, Math.min(total, p)))
  }
  const byPly = new Map((review?.moves ?? []).map((m) => [m.ply, m]))
  const marks: (MoveMark | null)[] = game.moves.map((_, i) => {
    const c = byPly.get(i)?.classification
    const st = c ? CLASS_STYLE[c] : undefined
    return st ? { colour: st.colour, label: st.label, symbol: st.symbol } : null
  })
  const played = ply > 0 ? byPly.get(ply - 1) : undefined
  const playedStyle = played?.classification ? CLASS_STYLE[played.classification] : undefined
  const showBest =
    played?.best && played.best.uci !== played.uci && !['book', 'forced', 'best', 'brilliant', 'great'].includes(played.classification ?? '')
  const arrows: BoardArrow[] = showBest && played?.best ? [{ from: played.best.uci.slice(0, 2), to: played.best.uci.slice(2, 4) }] : []
  const lastUci = ply > 0 ? ucis[ply - 1] : undefined

  // Retry: the position before the mistake, the mover tries again; judged from the stored lines.
  const retryMove = retry ? byPly.get(retry.index) : undefined
  const retryState = retryMove ? replay(game.initialFen, ucis.slice(0, retry!.index)) : null
  const onRetryMove = (uci: string) => {
    if (!retry || !retryMove) return
    const verdict = judgeRetry(retryMove.lines as EngineLine[], retryMove.colour, uci)
    setRetry({ ...retry, verdict, tried: uci })
  }

  const orientation: 'w' | 'b' = flipped ? 'b' : 'w'
  const canRetry = played && ['inaccuracy', 'mistake', 'miss', 'blunder'].includes(played.classification ?? '') && played.lines.length > 0

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,36rem)_1fr]">
      <div className="space-y-2">
        <div className="flex justify-between text-sm">
          <span>
            {orientation === 'w' ? game.black.name : game.white.name}{' '}
            <span className="text-muted">{(orientation === 'w' ? game.black.rating : game.white.rating) ?? ''}</span>
          </span>
        </div>
        {retryState ? (
          <Board
            fen={retryState.fen}
            orientation={orientation}
            legalMoves={retry?.verdict === 'correct' ? [] : legalMoves(retryState)}
            movableColour={retryMove!.colour}
            onMove={onRetryMove}
            lastMove={retry?.tried ? { from: retry.tried.slice(0, 2), to: retry.tried.slice(2, 4) } : null}
            id="review-retry-board"
          />
        ) : (
          <Board
            fen={pos.fen}
            orientation={orientation}
            lastMove={lastUci ? { from: lastUci.slice(0, 2), to: lastUci.slice(2, 4) } : null}
            arrows={arrows}
            id="review-board"
          />
        )}
        <div className="flex justify-between text-sm">
          <span>
            {orientation === 'w' ? game.white.name : game.black.name}{' '}
            <span className="text-muted">{(orientation === 'w' ? game.white.rating : game.black.rating) ?? ''}</span>
          </span>
          <button type="button" className="text-muted hover:text-text" onClick={() => setFlipped((f) => !f)}>
            Flip
          </button>
        </div>
        {review ? (
          <EvalGraph
            points={review.graph}
            current={ply}
            onSelect={select}
            marks={review.moves
              .filter((m) => ['brilliant', 'great', 'blunder', 'mistake', 'miss'].includes(m.classification ?? ''))
              .map((m) => ({ ply: m.ply + 1, colour: CLASS_STYLE[m.classification!]!.colour }))}
          />
        ) : null}
      </div>

      <div className="space-y-4">
        <Card className="space-y-3">
          <div>
            <CardTitle>
              {game.white.name} vs {game.black.name}
            </CardTitle>
            <p className="text-sm text-muted">
              {game.result ?? ''} {game.termination ? `· ${game.termination}` : ''}
              {review?.opening ? ` · ${review.opening.eco} ${review.opening.name}` : ''}
            </p>
          </div>
          {review ? (
            <Summary review={review} white={game.white.name} black={game.black.name} />
          ) : (
            <div className="flex items-center gap-2 text-sm text-muted" data-testid="review-status">
              {pending?.status === 'failed' || pending?.status === 'unavailable' ? (
                <>
                  <span>{pending.status === 'failed' ? 'The analysis failed.' : 'No review yet.'}</span>
                  <Button size="sm" onClick={request}>
                    <RotateCcw /> {pending.status === 'failed' ? 'Retry analysis' : 'Analyse this game'}
                  </Button>
                </>
              ) : (
                <>
                  <Spinner className="size-4" /> analysing…
                  {pending?.done !== undefined && pending.total ? ` ${pending.done} / ${pending.total}` : ''}
                </>
              )}
            </div>
          )}
        </Card>

        {played ? (
          <Card className="space-y-2" data-testid="move-explain">
            <p className="text-sm">
              <span className="font-semibold">{game.moves[ply - 1]?.san}</span>{' '}
              {playedStyle ? (
                <span style={{ color: playedStyle.colour }} className="font-semibold">
                  {playedStyle.label}
                </span>
              ) : null}
              {showBest && played.best ? <span className="text-muted"> · best was {played.best.san}</span> : null}
            </p>
            {played.best?.line.length ? <p className="text-xs text-muted">Engine line: {played.best.line.slice(0, 6).join(' ')}</p> : null}
            {canRetry && !retry ? (
              <Button size="sm" variant="secondary" onClick={() => setRetry({ index: ply - 1, verdict: null, tried: null })}>
                Retry this move
              </Button>
            ) : null}
            {retry ? (
              <div className="text-sm" role="status">
                {retry.verdict === null ? 'Find a better move on the board.' : null}
                {retry.verdict === 'correct' ? <span className="text-success">Correct, that is the best move.</span> : null}
                {retry.verdict === 'good' ? <span className="text-success">Good move. There was a slightly better one.</span> : null}
                {retry.verdict === 'try-again' ? <span className="text-danger">Not quite. Try again.</span> : null}
                {retry.verdict === 'unknown' ? <span className="text-muted">That move is outside the engine&apos;s top lines. Try another.</span> : null}
                <button type="button" className="ml-2 text-accent hover:underline" onClick={() => setRetry(null)}>
                  Done
                </button>
              </div>
            ) : null}
          </Card>
        ) : null}

        <Card className="space-y-2">
          <MoveList sans={game.moves.map((m) => m.san)} current={ply} onSelect={select} marks={marks} />
          <MoveNav current={ply} total={total} onSelect={select} />
        </Card>

        {review?.keyMoments.length ? (
          <Card>
            <CardTitle>Key moments</CardTitle>
            <ul className="mt-2 space-y-1 text-sm">
              {review.keyMoments.map((k) => (
                <li key={`${k.ply}-${k.label}`}>
                  <button type="button" className="hover:underline" onClick={() => select(k.ply + 1)}>
                    Move {Math.floor(k.ply / 2) + 1}
                    {k.ply % 2 === 0 ? '.' : '…'} {game.moves[k.ply]?.san}: {KEY_TEXT[k.label] ?? k.label}
                    {k.decisive ? ' (decisive)' : ''}
                  </button>
                </li>
              ))}
            </ul>
          </Card>
        ) : null}
        {game.source !== 'practice' ? null : (
          <Link href="/practice" className="text-sm text-accent hover:underline">
            Back to Practice Arena
          </Link>
        )}
      </div>
    </div>
  )
}

function Summary({ review, white, black }: { review: ReviewBody; white: string; black: string }) {
  const acc = (v: number | null) => (v === null ? '–' : v.toFixed(1))
  return (
    <div className="space-y-3" data-testid="review-summary">
      {review.tooShort ? (
        <p className="text-sm text-muted">Too short for accuracy.</p>
      ) : (
        <div className="grid grid-cols-2 gap-2 text-center">
          <div className="rounded-md bg-surface p-2">
            <div className="text-xs text-muted">{white}</div>
            <div className="text-2xl font-semibold tabular-nums" data-testid="accuracy-w">
              {acc(review.accuracy.w)}
            </div>
          </div>
          <div className="rounded-md bg-surface p-2">
            <div className="text-xs text-muted">{black}</div>
            <div className="text-2xl font-semibold tabular-nums" data-testid="accuracy-b">
              {acc(review.accuracy.b)}
            </div>
          </div>
        </div>
      )}
      <table className="w-full text-sm">
        <tbody>
          {CLASS_ORDER.map((c) => {
            const w = review.counts.w[c] ?? 0
            const b = review.counts.b[c] ?? 0
            if (w + b === 0) return null
            const st = CLASS_STYLE[c]!
            return (
              <tr key={c}>
                <td className="w-10 text-center tabular-nums">{w}</td>
                <td>
                  <span className="flex items-center justify-center gap-1.5">
                    <span
                      className="inline-flex size-4 items-center justify-center rounded-full text-[9px] font-bold text-black"
                      style={{ backgroundColor: st.colour }}
                      aria-hidden
                    >
                      {st.symbol}
                    </span>
                    {st.label}
                  </span>
                </td>
                <td className="w-10 text-center tabular-nums">{b}</td>
              </tr>
            )
          })}
        </tbody>
      </table>
      <p className="text-xs text-muted">
        {review.engineVersion} · depth {review.depth}
      </p>
    </div>
  )
}
