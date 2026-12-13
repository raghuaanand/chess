'use client'
import * as React from 'react'
import { useRouter } from 'next/navigation'
import { toast } from 'sonner'
import { UserPlus, UserCheck, Clock3 } from 'lucide-react'
import { Button, PresenceDot } from '@chess/ui'
import type { PresenceStatus } from '@chess/protocol'
import { usePresence } from '@/lib/socket/presence-store'
import { ChallengeButton } from '@/features/challenge/challenge-dialog'
import { errorText } from '@/lib/error-text'

export function LivePresence({ userId, initial }: { userId: string; initial: PresenceStatus }) {
  const status = usePresence(userId, initial)
  return (
    <span className="inline-flex items-center gap-1.5 text-sm font-normal text-muted">
      <PresenceDot status={status} />
      {status === 'online' ? 'Online' : status === 'playing' ? 'Playing' : 'Offline'}
    </span>
  )
}

export function ProfileActions({
  user,
  friendship,
}: {
  user: { userId: string; username: string }
  friendship: 'none' | 'friends' | 'outgoing' | 'incoming'
}) {
  const router = useRouter()
  const [busy, setBusy] = React.useState(false)

  const addFriend = async () => {
    setBusy(true)
    const res = await fetch('/api/friends/requests', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ username: user.username }),
    })
    setBusy(false)
    if (!res.ok) {
      const b = (await res.json().catch(() => ({}))) as { code?: string; message?: string }
      return toast.error(b.message ?? errorText(b.code ?? 'INTERNAL'))
    }
    toast.success(friendship === 'incoming' ? `You and ${user.username} are now friends` : 'Friend request sent')
    router.refresh()
  }

  return (
    <div className="flex flex-wrap gap-2">
      {friendship === 'friends' ? (
        <Button variant="secondary" disabled>
          <UserCheck /> Friends
        </Button>
      ) : friendship === 'outgoing' ? (
        <Button variant="secondary" disabled>
          <Clock3 /> Request sent
        </Button>
      ) : (
        <Button variant="secondary" onClick={addFriend} disabled={busy}>
          <UserPlus /> {friendship === 'incoming' ? 'Accept friend request' : 'Add friend'}
        </Button>
      )}
      <ChallengeButton user={user} />
    </div>
  )
}
