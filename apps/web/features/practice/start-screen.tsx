'use client'
import * as React from 'react'
import Link from 'next/link'
import { useQuery } from '@tanstack/react-query'
import { STARTING_FEN, parsePgn, replay, validateFen } from '@chess/chess-core'
import { Board, Button, Card, CardTitle, Input, Label, Spinner, Tabs, TabsContent, TabsList, TabsTrigger, cn } from '@chess/ui'
import { rest } from '@chess/protocol'
import { useMe } from '@/lib/use-me'
import { LevelPicker, Segmented, pickColour, useStartPractice, type ColourPick } from './options'

type Tab = 'standard' | 'fen' | 'pgn' | 'opening' | 'mine'

/** Practice Arena start screen (spec 07): pick a position, level, colour and mode. */
export function PracticeStartScreen() {
  const [tab, setTab] = React.useState<Tab>('standard')
  const [level, setLevel] = React.useState(5)
  const [colour, setColour] = React.useState<ColourPick>('w')
  const [mode, setMode] = React.useState<'free' | 'replay'>('free')
  const [fen, setFen] = React.useState('')
  const [pgn, setPgn] = React.useState('')
  const [ply, setPly] = React.useState(0)
  const [opening, setOpening] = React.useState<{ eco: string; name: string; uci: string[]; fen: string } | null>(null)
  const [game, setGame] = React.useState<{ gameId: string; label: string } | null>(null)
  const { start, busy } = useStartPractice()

  const realGame = tab === 'pgn' || tab === 'mine'
  const effectiveMode = realGame ? mode : 'free'

  // Preview position for the chosen start.
  const preview = React.useMemo(() => {
    try {
      if (tab === 'fen') return validateFen(fen.trim()).ok ? fen.trim() : null
      if (tab === 'pgn') {
        const g = parsePgn(pgn)
        return replay(g.initialFen, g.moves.slice(0, Math.min(ply, g.moves.length))).fen
      }
      if (tab === 'opening') return opening?.fen ?? null
      if (tab === 'mine') return null
      return STARTING_FEN
    } catch {
      return null
    }
  }, [tab, fen, pgn, ply, opening])
  const pgnPlies = React.useMemo(() => {
    try {
      return parsePgn(pgn).moves.length
    } catch {
      return 0
    }
  }, [pgn])

  const startNow = () => {
    const startBody =
      tab === 'standard'
        ? { type: 'standard' }
        : tab === 'fen'
          ? { type: 'fen', fen: fen.trim() }
          : tab === 'pgn'
            ? { type: 'pgn', pgn, ply }
            : tab === 'opening' && opening
              ? { type: 'opening', eco: opening.eco, name: opening.name }
              : tab === 'mine' && game
                ? { type: 'game', gameId: game.gameId, ply }
                : null
    if (!startBody) return
    void start({ start: startBody, colour: pickColour(colour), level, mode: effectiveMode })
  }
  const ready =
    tab === 'standard' || (tab === 'fen' && preview) || (tab === 'pgn' && pgnPlies > 0) || (tab === 'opening' && opening) || (tab === 'mine' && game)

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,26rem)_1fr]">
      <div className="space-y-2">
        {preview ? <Board fen={preview} orientation={colour === 'b' ? 'b' : 'w'} id="practice-preview" /> : (
          <div className="flex aspect-square items-center justify-center rounded-md border border-dashed border-border text-sm text-muted">
            Choose a position
          </div>
        )}
        <p className="text-sm text-muted">
          Want a real master game?{' '}
          <Link href="/practice/library" className="text-accent hover:underline">
            Browse the game library →
          </Link>
        </p>
      </div>
      <Card className="space-y-5">
        <CardTitle>Practice Arena</CardTitle>
        <Tabs value={tab} onValueChange={(v) => setTab(v as Tab)}>
          <TabsList>
            <TabsTrigger value="standard">Start</TabsTrigger>
            <TabsTrigger value="fen">FEN</TabsTrigger>
            <TabsTrigger value="pgn">PGN</TabsTrigger>
            <TabsTrigger value="opening">Opening</TabsTrigger>
            <TabsTrigger value="mine">My games</TabsTrigger>
          </TabsList>
          <TabsContent value="standard" className="pt-3 text-sm text-muted">
            The normal starting position.
          </TabsContent>
          <TabsContent value="fen" className="space-y-1 pt-3">
            <Label htmlFor="fen">Position (FEN)</Label>
            <Input id="fen" value={fen} onChange={(e) => setFen(e.target.value)} placeholder={STARTING_FEN} />
            {fen && !preview ? <p className="text-xs text-danger">Not a legal position.</p> : null}
          </TabsContent>
          <TabsContent value="pgn" className="space-y-2 pt-3">
            <Label htmlFor="pgn">Paste a PGN</Label>
            <textarea
              id="pgn"
              value={pgn}
              onChange={(e) => setPgn(e.target.value)}
              rows={5}
              className="w-full rounded-md border border-border bg-surface p-2 font-mono text-xs"
              placeholder="1. e4 e5 2. Nf3 Nc6 …"
            />
            {pgn && pgnPlies === 0 ? <p className="text-xs text-danger">Could not read that PGN.</p> : null}
            {pgnPlies > 0 ? <PlySlider ply={ply} max={pgnPlies} onChange={setPly} /> : null}
          </TabsContent>
          <TabsContent value="opening" className="pt-3">
            <OpeningSearch value={opening} onPick={setOpening} />
          </TabsContent>
          <TabsContent value="mine" className="space-y-2 pt-3">
            <MyGames value={game?.gameId ?? null} onPick={(g) => setGame(g)} />
            {game ? (
              <div className="space-y-1">
                <Label htmlFor="ply">Start after half-move</Label>
                <Input id="ply" type="number" min={0} value={ply} onChange={(e) => setPly(Math.max(0, Number(e.target.value) || 0))} />
              </div>
            ) : null}
          </TabsContent>
        </Tabs>
        <LevelPicker value={level} onChange={setLevel} />
        <Segmented
          label="I play"
          value={colour}
          onChange={setColour}
          options={[
            { v: 'w', label: 'White' },
            { v: 'random', label: 'Random' },
            { v: 'b', label: 'Black' },
          ]}
        />
        <Segmented
          label="Mode"
          value={effectiveMode}
          onChange={setMode}
          options={[
            { v: 'free', label: 'Free play' },
            { v: 'replay', label: 'Replay the real game', disabled: !realGame },
          ]}
        />
        <Button size="lg" className="w-full" disabled={!ready || busy} onClick={startNow}>
          {busy ? 'Starting…' : 'Start practice'}
        </Button>
      </Card>
    </div>
  )
}

export function PlySlider({ ply, max, onChange }: { ply: number; max: number; onChange: (p: number) => void }) {
  return (
    <div className="space-y-1">
      <Label htmlFor="ply-slider">
        Start after move {Math.ceil(ply / 2)}
        {ply % 2 === 1 ? ' (Black to move)' : ply > 0 ? ' (White to move)' : ''} · half-move {ply} / {max}
      </Label>
      <input id="ply-slider" type="range" min={0} max={max} value={ply} onChange={(e) => onChange(Number(e.target.value))} className="w-full" />
    </div>
  )
}

function OpeningSearch({
  value,
  onPick,
}: {
  value: { eco: string; name: string } | null
  onPick: (o: { eco: string; name: string; uci: string[]; fen: string }) => void
}) {
  const [q, setQ] = React.useState('')
  const [debounced, setDebounced] = React.useState('')
  React.useEffect(() => {
    const id = window.setTimeout(() => setDebounced(q.trim()), 250)
    return () => window.clearTimeout(id)
  }, [q])
  const res = useQuery({
    queryKey: ['openings', debounced],
    enabled: debounced.length > 0,
    queryFn: async () => {
      const r = await fetch(`/api/openings?q=${encodeURIComponent(debounced)}`)
      return rest.OpeningsResponse.parse(await r.json())
    },
  })
  return (
    <div className="space-y-2">
      <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Sicilian, Ruy Lopez, C50…" aria-label="Search openings" />
      {res.isFetching ? <Spinner className="size-4" /> : null}
      <ul className="max-h-56 overflow-y-auto text-sm">
        {res.data?.openings.map((o) => (
          <li key={`${o.eco}-${o.name}`}>
            <button
              type="button"
              onClick={() => onPick(o)}
              className={cn('w-full rounded px-2 py-1 text-left hover:bg-elevated', value?.name === o.name && 'bg-accent/15')}
            >
              <span className="text-muted tabular-nums">{o.eco}</span> {o.name}
            </button>
          </li>
        ))}
      </ul>
    </div>
  )
}

function MyGames({ value, onPick }: { value: string | null; onPick: (g: { gameId: string; label: string }) => void }) {
  const me = useMe()
  const username = me.data?.username
  const res = useQuery({
    queryKey: ['my-games', username],
    enabled: Boolean(username),
    queryFn: async () => {
      const r = await fetch(`/api/users/${username}/games`)
      return rest.GameHistoryResponse.parse(await r.json())
    },
  })
  if (res.isLoading) return <Spinner className="size-4" />
  const games = res.data?.games ?? []
  if (games.length === 0) return <p className="text-sm text-muted">No finished games yet.</p>
  return (
    <ul className="max-h-56 overflow-y-auto text-sm">
      {games.map((g) => {
        const label = `${g.white.username} vs ${g.black.username} · ${g.result}`
        return (
          <li key={g.gameId}>
            <button
              type="button"
              onClick={() => onPick({ gameId: g.gameId, label })}
              className={cn('w-full rounded px-2 py-1 text-left hover:bg-elevated', value === g.gameId && 'bg-accent/15')}
            >
              {label} <span className="text-muted">· {new Date(g.endedAt).toLocaleDateString()}</span>
            </button>
          </li>
        )
      })}
    </ul>
  )
}
