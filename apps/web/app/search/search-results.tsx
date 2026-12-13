'use client'
import * as React from 'react'
import Link from 'next/link'
import { Avatar, Badge, EmptyState, Input, PresenceDot, RatingChip, Skeleton } from '@chess/ui'
import { usePlayerSearch } from '@/lib/use-player-search'
import { usePresenceStore } from '@/lib/socket/presence-store'
import { ChallengeButton } from '@/features/challenge/challenge-dialog'

export function SearchResults({ initialQuery }: { initialQuery: string }) {
  const [q, setQ] = React.useState(initialQuery)
  const { data, isFetching, isError } = usePlayerSearch(q)
  const live = usePresenceStore((s) => s.byUser)
  return (
    <div className="mt-4 space-y-4">
      <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Type at least 2 letters of a username" aria-label="Username" autoFocus />
      {q.trim().length < 2 ? <p className="text-sm text-muted">Search by username prefix, e.g. &ldquo;mag&rdquo;.</p> : null}
      {isError ? <p className="text-sm text-danger">Search failed. Try again.</p> : null}
      {isFetching && !data ? <Skeleton className="h-32" /> : null}
      {data && data.length === 0 && q.trim().length >= 2 ? <EmptyState title="No players found" /> : null}
      <ul className="divide-y divide-border">
        {data?.map((u) => {
          const status = live[u.userId]?.status ?? u.status
          return (
            <li key={u.userId} className="flex items-center gap-3 py-3">
              <Avatar name={u.username} src={u.avatarUrl} />
              <div className="min-w-0 flex-1">
                <Link href={`/u/${u.username}`} className="flex items-center gap-2 font-medium hover:underline">
                  {u.username} <PresenceDot status={status} />
                  {u.isFriend ? <Badge tone="accent">Friend</Badge> : null}
                </Link>
                <div className="text-xs text-muted">
                  {u.ratingCategory ?? 'blitz'} <RatingChip rating={u.rating} />
                </div>
              </div>
              {status !== 'offline' ? <ChallengeButton user={u} size="sm" variant="secondary" /> : null}
            </li>
          )
        })}
      </ul>
    </div>
  )
}
