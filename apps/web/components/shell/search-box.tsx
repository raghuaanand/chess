'use client'
import * as React from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Search } from 'lucide-react'
import { PresenceDot, RatingChip } from '@chess/ui'
import { usePlayerSearch } from '@/lib/use-player-search'

/** Nav search: debounced prefix search with a small dropdown; Enter opens the full /search page. */
export function SearchBox() {
  const [q, setQ] = React.useState('')
  const [open, setOpen] = React.useState(false)
  const router = useRouter()
  const { data, isFetching } = usePlayerSearch(q)
  return (
    <div className="relative hidden sm:block">
      <form
        role="search"
        onSubmit={(e) => {
          e.preventDefault()
          if (q.trim()) router.push(`/search?q=${encodeURIComponent(q.trim())}`)
          setOpen(false)
        }}
      >
        <Search className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted" aria-hidden />
        <input
          value={q}
          onChange={(e) => {
            setQ(e.target.value)
            setOpen(true)
          }}
          onFocus={() => setOpen(true)}
          onBlur={() => setTimeout(() => setOpen(false), 150)}
          placeholder="Find a player"
          aria-label="Find a player"
          className="h-9 w-56 rounded-md border border-border bg-surface pl-8 pr-2 text-sm placeholder:text-muted"
        />
      </form>
      {open && q.trim().length >= 2 ? (
        <div className="absolute right-0 mt-1 w-72 rounded-md border border-border bg-elevated p-1 shadow-2">
          {isFetching && !data ? <p className="px-2 py-1.5 text-sm text-muted">Searching…</p> : null}
          {data && data.length === 0 ? <p className="px-2 py-1.5 text-sm text-muted">No players found</p> : null}
          {data?.slice(0, 6).map((u) => (
            <Link key={u.userId} href={`/u/${u.username}`} className="flex items-center gap-2 rounded-sm px-2 py-1.5 text-sm hover:bg-border/60">
              <PresenceDot status={u.status} />
              <span className="flex-1 truncate">{u.username}</span>
              <RatingChip rating={u.rating} className="text-muted" />
            </Link>
          ))}
        </div>
      ) : null}
    </div>
  )
}
