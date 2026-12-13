'use client'
import * as React from 'react'
import Link from 'next/link'
import { useQuery } from '@tanstack/react-query'
import { rest } from '@chess/protocol'
import { Button, Card, CardTitle, EmptyState, Input, Label, Spinner } from '@chess/ui'
import { LEVEL_LABELS, useStartPractice } from './options'

/** Real games to replay (spec 07). Search by player, ECO and minimum rating; 25 per page. */
export function LibraryScreen() {
  const [player, setPlayer] = React.useState('')
  const [eco, setEco] = React.useState('')
  const [minElo, setMinElo] = React.useState('')
  const [filters, setFilters] = React.useState({ q: '', eco: '', minElo: '' })
  const [pages, setPages] = React.useState<string[]>(['0'])
  const [level, setLevel] = React.useState(5)
  const [mode, setMode] = React.useState<'replay' | 'free'>('replay')
  const cursor = pages[pages.length - 1]!
  const { start, busy } = useStartPractice()

  const res = useQuery({
    queryKey: ['library', filters, cursor],
    queryFn: async () => {
      const p = new URLSearchParams()
      if (filters.q) p.set('q', filters.q)
      if (filters.eco) p.set('eco', filters.eco)
      if (filters.minElo) p.set('minElo', filters.minElo)
      p.set('cursor', cursor)
      const r = await fetch(`/api/library/games?${p}`)
      if (!r.ok) throw new Error('search failed')
      return rest.LibrarySearchResponse.parse(await r.json())
    },
  })

  const search = (e: React.FormEvent) => {
    e.preventDefault()
    setFilters({ q: player.trim(), eco: eco.trim().toUpperCase(), minElo: minElo.trim() })
    setPages(['0'])
  }
  const play = (libraryGameId: string, colour: 'w' | 'b') =>
    void start({ start: { type: 'library', libraryGameId, ply: 0 }, colour, level, mode })

  return (
    <div className="space-y-4">
      <div className="flex items-baseline justify-between">
        <h1 className="text-2xl font-semibold">Game library</h1>
        <Link href="/practice" className="text-sm text-accent hover:underline">
          ← Practice Arena
        </Link>
      </div>
      <Card>
        <form onSubmit={search} className="grid gap-3 sm:grid-cols-[1fr_8rem_8rem_auto] sm:items-end">
          <div>
            <Label htmlFor="lib-player">Player</Label>
            <Input id="lib-player" value={player} onChange={(e) => setPlayer(e.target.value)} placeholder="name" />
          </div>
          <div>
            <Label htmlFor="lib-eco">ECO</Label>
            <Input id="lib-eco" value={eco} onChange={(e) => setEco(e.target.value)} placeholder="B90" maxLength={3} />
          </div>
          <div>
            <Label htmlFor="lib-elo">Min rating</Label>
            <Input id="lib-elo" type="number" value={minElo} onChange={(e) => setMinElo(e.target.value)} placeholder="2000" />
          </div>
          <Button type="submit">Search</Button>
        </form>
        <div className="mt-3 flex flex-wrap items-center gap-3 text-sm">
          <label className="flex items-center gap-2">
            Level
            <select value={level} onChange={(e) => setLevel(Number(e.target.value))} className="rounded-md border border-border bg-surface px-2 py-1">
              {Array.from({ length: 10 }, (_, i) => i + 1).map((l) => (
                <option key={l} value={l}>
                  {l} ({LEVEL_LABELS[l]})
                </option>
              ))}
            </select>
          </label>
          <label className="flex items-center gap-2">
            Mode
            <select value={mode} onChange={(e) => setMode(e.target.value as 'replay' | 'free')} className="rounded-md border border-border bg-surface px-2 py-1">
              <option value="replay">Replay (computer plays the real moves)</option>
              <option value="free">Free play</option>
            </select>
          </label>
        </div>
      </Card>
      <Card>
        <CardTitle>Games</CardTitle>
        {res.isLoading ? (
          <Spinner className="mt-3" />
        ) : res.data && res.data.games.length > 0 ? (
          <ul className="mt-2 divide-y divide-border" data-testid="library-results">
            {res.data.games.map((g) => (
              <li key={g.libraryGameId} className="flex flex-wrap items-center gap-3 py-2 text-sm">
                <div className="min-w-0 flex-1">
                  <div className="font-medium">
                    {g.white} <span className="text-muted">{g.whiteElo ?? ''}</span> – {g.black}{' '}
                    <span className="text-muted">{g.blackElo ?? ''}</span>
                  </div>
                  <div className="text-xs text-muted">
                    {g.result} · {g.eco ?? '—'} · {Math.ceil(g.plies / 2)} moves {g.event ? `· ${g.event}` : ''} {g.date ? `· ${g.date}` : ''}
                  </div>
                </div>
                <Button size="sm" variant="secondary" disabled={busy} onClick={() => play(g.libraryGameId, 'w')}>
                  Play as White
                </Button>
                <Button size="sm" variant="secondary" disabled={busy} onClick={() => play(g.libraryGameId, 'b')}>
                  Play as Black
                </Button>
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState title="No games found">Try a shorter name or a lower rating.</EmptyState>
        )}
        <div className="mt-3 flex justify-between">
          <Button variant="secondary" size="sm" disabled={pages.length <= 1} onClick={() => setPages((p) => p.slice(0, -1))}>
            ← Previous
          </Button>
          <span className="text-sm text-muted">Page {pages.length}</span>
          <Button
            variant="secondary"
            size="sm"
            disabled={!res.data?.nextCursor}
            onClick={() => res.data?.nextCursor && setPages((p) => [...p, res.data!.nextCursor!])}
          >
            Next →
          </Button>
        </div>
      </Card>
    </div>
  )
}
