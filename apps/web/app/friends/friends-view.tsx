'use client'
import * as React from 'react'
import Link from 'next/link'
import { useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { Button, Card, CardTitle, EmptyState, RatingChip } from '@chess/ui'
import { FriendsOnline, useFriends } from '@/features/friends/friends-online'

async function post(url: string, method = 'POST'): Promise<boolean> {
  const res = await fetch(url, { method })
  if (!res.ok) toast.error('That didn’t work. Please try again.')
  return res.ok
}

export function FriendsView() {
  const qc = useQueryClient()
  const { data } = useFriends()
  const refresh = () => qc.invalidateQueries({ queryKey: ['friends'] })
  const incoming = data?.incoming ?? []
  const outgoing = data?.outgoing ?? []

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_22rem]">
      <Card>
        <CardTitle>Friends</CardTitle>
        <p className="mt-1 text-sm text-muted">Online first. Challenge anyone who is online.</p>
        <div className="mt-3">
          <FriendsOnline />
        </div>
      </Card>
      <div className="space-y-6">
        <Card>
          <CardTitle>Requests</CardTitle>
          {incoming.length === 0 ? (
            <div className="mt-3">
              <EmptyState title="No requests" />
            </div>
          ) : (
            <ul className="mt-3 space-y-2">
              {incoming.map((r) => (
                <li key={r.requestId} className="flex items-center gap-2">
                  <Link href={`/u/${r.from.username}`} className="flex-1 truncate font-medium hover:underline">
                    {r.from.username}
                  </Link>
                  <RatingChip rating={r.from.rating} className="text-sm text-muted" />
                  <Button size="sm" onClick={async () => (await post(`/api/friends/requests/${r.requestId}/accept`)) && refresh()}>
                    Accept
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={async () => (await post(`/api/friends/requests/${r.requestId}/decline`)) && refresh()}
                  >
                    Decline
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </Card>
        <Card>
          <CardTitle>Sent</CardTitle>
          {outgoing.length === 0 ? (
            <p className="mt-2 text-sm text-muted">No pending requests.</p>
          ) : (
            <ul className="mt-3 space-y-2">
              {outgoing.map((r) => (
                <li key={r.requestId} className="flex items-center gap-2">
                  <Link href={`/u/${r.to.username}`} className="flex-1 truncate hover:underline">
                    {r.to.username}
                  </Link>
                  <Button size="sm" variant="ghost" onClick={async () => (await post(`/api/friends/${r.to.userId}`, 'DELETE')) && refresh()}>
                    Cancel
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </div>
  )
}
