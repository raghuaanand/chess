'use client'
import Link from 'next/link'
import { useQuery } from '@tanstack/react-query'
import { rest } from '@chess/protocol'
import { EmptyState, PresenceDot, RatingChip, Skeleton } from '@chess/ui'
import { usePresenceStore } from '@/lib/socket/presence-store'
import { ChallengeButton } from '@/features/challenge/challenge-dialog'

export function useFriends() {
  return useQuery({
    queryKey: ['friends'],
    queryFn: async () => {
      const res = await fetch('/api/friends', { cache: 'no-store' })
      if (!res.ok) throw new Error(String(res.status))
      return rest.FriendsResponse.parse(await res.json())
    },
  })
}

/** Friends with live presence (REST status, then `presence:update` overrides). */
export function FriendsOnline({ compact = false }: { compact?: boolean }) {
  const { data, isLoading, isError } = useFriends()
  const live = usePresenceStore((s) => s.byUser)
  if (isLoading) return <Skeleton className="h-24" />
  if (isError) return <p className="text-sm text-danger">Couldn&apos;t load friends.</p>
  const order = { online: 0, playing: 1, offline: 2 } as const
  const friends = (data?.friends ?? [])
    .map((f) => ({ ...f, status: live[f.userId]?.status ?? f.status }))
    .sort((a, b) => order[a.status] - order[b.status] || a.username.localeCompare(b.username))
  if (friends.length === 0)
    return (
      <EmptyState title="No friends yet">
        Use <span className="text-text">Find a player</span> at the top to add friends.
      </EmptyState>
    )
  return (
    <ul className="divide-y divide-border">
      {(compact ? friends.slice(0, 8) : friends).map((f) => (
        <li key={f.userId} className="flex items-center gap-3 py-2">
          <PresenceDot status={f.status} />
          <Link href={`/u/${f.username}`} className="flex-1 truncate font-medium hover:underline">
            {f.username}
          </Link>
          <RatingChip rating={f.rating} className="text-sm text-muted" />
          {f.status === 'online' ? <ChallengeButton user={f} size="sm" variant="secondary" /> : null}
          {f.status === 'playing' && f.gameId ? (
            <Link href={`/game/${f.gameId}`} className="text-sm text-accent hover:underline">
              Watch
            </Link>
          ) : null}
        </li>
      ))}
    </ul>
  )
}
