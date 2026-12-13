'use client'
import * as React from 'react'
import { useRouter } from 'next/navigation'
import { toast } from 'sonner'
import { useSocket } from '@/lib/socket/provider'
import { DECLINE_TEXT } from '@/lib/error-text'
import { useChallengeStore } from './store'

/** Wires challenge + game-start events to the store and navigation. Mounted once in the root layout. */
export function ChallengeListener() {
  const { socket } = useSocket()
  const router = useRouter()
  const { addIncoming, update } = useChallengeStore.getState()

  React.useEffect(() => {
    if (!socket) return
    const onReceived = ({ challenge }: { challenge: Parameters<typeof addIncoming>[0] }) => {
      addIncoming(challenge)
      if (document.hidden && 'Notification' in window && Notification.permission === 'granted') {
        new Notification(`${challenge.from.username} challenges you`, { tag: challenge.challengeId })
      }
    }
    const onUpdated = (u: { challengeId: string; status: Parameters<typeof update>[1]; reason?: Parameters<typeof update>[2]; gameId?: string }) => {
      const out = useChallengeStore.getState().outgoing
      update(u.challengeId, u.status, u.reason)
      if (out?.challengeId === u.challengeId) {
        if (u.status === 'declined') toast(`${out.toUsername} ${DECLINE_TEXT[u.reason ?? 'generic'] ?? DECLINE_TEXT['generic']}`)
        if (u.status === 'expired') toast('Challenge expired.')
      }
    }
    const onStart = ({ gameId }: { gameId: string }) => {
      useChallengeStore.setState({ outgoing: null })
      router.push(`/game/${gameId}`)
    }
    socket.on('challenge:received', onReceived)
    socket.on('challenge:updated', onUpdated)
    socket.on('game:start', onStart)
    return () => {
      socket.off('challenge:received', onReceived)
      socket.off('challenge:updated', onUpdated)
      socket.off('game:start', onStart)
    }
  }, [socket, router, addIncoming, update])

  return null
}
