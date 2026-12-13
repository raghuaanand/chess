'use client'
import * as React from 'react'
import { toast } from 'sonner'
import type { FactPayload } from '@chess/protocol'
import { sendCommand, useSocket } from '@/lib/socket/provider'
import { errorText } from '@/lib/error-text'
import { useGameStore } from './store'
import { playSound } from './sounds'

/**
 * Joins the game room, feeds every `game:*` fact into the store, re-joins after reconnects or ply gaps,
 * and subscribes to live evals when the server says they are visible to this viewer.
 */
export function useLiveGame(gameId: string): { joinError: string | null; rejoin: () => void } {
  const { socket, connected } = useSocket()
  const [joinError, setJoinError] = React.useState<string | null>(null)
  const needsResync = useGameStore((s) => s.needsResync)
  const evalVisible = useGameStore((s) => s.view?.snapshot.evalVisible ?? false)

  const rejoin = React.useCallback(async () => {
    if (!socket) return
    const res = await sendCommand(socket, 'game:join', { gameId })
    if (!res.ok) return setJoinError(errorText(res.code, res.message))
    setJoinError(null)
    useGameStore.getState().setSnapshot(res.state)
  }, [socket, gameId])

  React.useEffect(() => {
    useGameStore.getState().reset()
  }, [gameId])

  React.useEffect(() => {
    if (connected) void rejoin()
  }, [connected, rejoin])

  React.useEffect(() => {
    if (needsResync) void rejoin()
  }, [needsResync, rejoin])

  React.useEffect(() => {
    if (!socket) return
    const st = useGameStore.getState
    const mine = (p: { gameId: string }) => p.gameId === gameId
    const onMoved = (f: FactPayload<'game:moved'>) => {
      if (!mine(f)) return
      const before = st().view?.moves.length ?? 0
      st().onMoved(f)
      if ((st().view?.moves.length ?? 0) > before) playSound(f.san.includes('x') ? 'capture' : 'move')
    }
    const onClock = (f: FactPayload<'game:clock'>) => mine(f) && st().onClock(f)
    const onStart = (f: FactPayload<'game:start'>) => {
      if (mine(f)) void rejoin()
    }
    const onDrawOffered = (f: FactPayload<'game:draw:offered'>) => {
      if (!mine(f)) return
      st().patch({ drawOfferBy: f.by })
      if (st().view?.snapshot.you && f.by !== st().view?.snapshot.you) toast('Your opponent offers a draw')
    }
    const onDrawDeclined = (f: FactPayload<'game:draw:declined'>) => {
      if (!mine(f)) return
      st().patch({ drawOfferBy: undefined })
      if (st().view?.snapshot.you && f.by !== st().view?.snapshot.you) toast('Draw offer declined')
    }
    const onConn = (f: FactPayload<'game:opponent:connection'>) => {
      if (!mine(f)) return
      st().patch({ opponentConnected: f.connected, claimableAt: f.connected ? undefined : f.claimableAt })
    }
    const onEnd = (f: FactPayload<'game:end'>) => {
      if (!mine(f)) return
      st().onEnd(f)
      playSound('end')
    }
    const onRematchOffered = (f: FactPayload<'game:rematch:offered'>) => {
      if (!mine(f)) return
      st().patch({ rematchOfferBy: f.by })
    }
    const onRematchDeclined = (f: FactPayload<'game:rematch:declined'>) => {
      if (!mine(f)) return
      st().patch({ rematchOfferBy: undefined })
      if (st().view?.snapshot.you && f.by !== st().view?.snapshot.you) toast('Rematch declined')
    }
    const onEval = (f: FactPayload<'eval:update'>) => {
      if (!mine(f)) return
      st().setEval({ ply: f.ply, features: f.features, prob: { w: f.prob.w, d: f.prob.d, b: f.prob.l }, modelVersion: f.modelVersion })
    }
    const onReviewReady = (f: FactPayload<'review:ready'>) => mine(f) && st().setReviewReady()

    socket.on('game:moved', onMoved)
    socket.on('game:clock', onClock)
    socket.on('game:start', onStart)
    socket.on('game:draw:offered', onDrawOffered)
    socket.on('game:draw:declined', onDrawDeclined)
    socket.on('game:opponent:connection', onConn)
    socket.on('game:end', onEnd)
    socket.on('game:rematch:offered', onRematchOffered)
    socket.on('game:rematch:declined', onRematchDeclined)
    socket.on('eval:update', onEval)
    socket.on('review:ready', onReviewReady)
    return () => {
      socket.off('game:moved', onMoved)
      socket.off('game:clock', onClock)
      socket.off('game:start', onStart)
      socket.off('game:draw:offered', onDrawOffered)
      socket.off('game:draw:declined', onDrawDeclined)
      socket.off('game:opponent:connection', onConn)
      socket.off('game:end', onEnd)
      socket.off('game:rematch:offered', onRematchOffered)
      socket.off('game:rematch:declined', onRematchDeclined)
      socket.off('eval:update', onEval)
      socket.off('review:ready', onReviewReady)
    }
  }, [socket, gameId, rejoin])

  // Live evals only when the server says this viewer may see them (rule 6).
  React.useEffect(() => {
    if (!socket || !connected || !evalVisible) return
    void sendCommand(socket, 'eval:subscribe', { gameId })
    return () => {
      void sendCommand(socket, 'eval:unsubscribe', { gameId })
    }
  }, [socket, connected, evalVisible, gameId])

  return { joinError, rejoin: () => void rejoin() }
}
