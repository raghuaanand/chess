'use client'
import * as React from 'react'
import { useRouter } from 'next/navigation'
import { toast } from 'sonner'
import { Flag, Handshake, RotateCcw, X } from 'lucide-react'
import { Button, Dialog, DialogClose, DialogContent } from '@chess/ui'
import type { CommandName, GameState } from '@chess/protocol'
import { sendCommand, useSocket } from '@/lib/socket/provider'
import { errorText } from '@/lib/error-text'

type ByIdCommand = Extract<
  CommandName,
  | 'game:abort'
  | 'game:resign'
  | 'game:draw:offer'
  | 'game:draw:accept'
  | 'game:draw:decline'
  | 'game:claim-win'
  | 'game:rematch:offer'
  | 'game:rematch:decline'
>

export function useGameCommand(gameId: string) {
  const { socket } = useSocket()
  return React.useCallback(
    async (cmd: ByIdCommand) => {
      const res = await sendCommand(socket, cmd, { gameId })
      if (!res.ok) toast.error(errorText(res.code, res.message))
      return res.ok
    },
    [socket, gameId],
  )
}

/** Resign / draw / abort / claim, for a player of a game in progress. */
export function GameControls({ s, now }: { s: GameState; now: number }) {
  const run = useGameCommand(s.gameId)
  const [confirmResign, setConfirmResign] = React.useState(false)
  const you = s.you
  if (!you || s.status === 'ended' || s.status === 'aborted') return null
  // Abort is allowed until you have made your first move (spec 04).
  const yourMoves = Math.floor((s.ply + (you === 'w' ? 1 : 0)) / 2)
  const canAbort = yourMoves === 0
  const theyOffered = s.drawOfferBy !== undefined && s.drawOfferBy !== you
  const youOffered = s.drawOfferBy === you
  const canClaim = s.opponentConnected === false && s.claimableAt !== undefined && now >= s.claimableAt

  return (
    <div className="space-y-2">
      {theyOffered ? (
        <div className="flex items-center gap-2 rounded-md border border-accent/40 bg-accent/10 p-2 text-sm">
          <span className="flex-1">Draw offered</span>
          <Button size="sm" onClick={() => run('game:draw:accept')}>
            Accept
          </Button>
          <Button size="sm" variant="secondary" onClick={() => run('game:draw:decline')}>
            Decline
          </Button>
        </div>
      ) : null}
      {s.opponentConnected === false ? (
        <div className="rounded-md border border-warning/40 bg-warning/10 p-2 text-sm">
          Opponent disconnected.
          {s.claimableAt !== undefined && !canClaim ? (
            <span> You can claim the win in {Math.max(0, Math.ceil((s.claimableAt - now) / 1000))} s.</span>
          ) : null}
          {canClaim ? (
            <Button size="sm" className="ml-2" onClick={() => run('game:claim-win')}>
              Claim win
            </Button>
          ) : null}
        </div>
      ) : null}
      <div className="flex flex-wrap gap-2">
        {canAbort ? (
          <Button variant="secondary" size="sm" onClick={() => run('game:abort')}>
            <X /> Abort
          </Button>
        ) : (
          <>
            <Button variant="secondary" size="sm" disabled={youOffered || theyOffered} onClick={() => run('game:draw:offer')}>
              <Handshake /> {youOffered ? 'Draw offered' : 'Offer draw'}
            </Button>
            <Button variant="secondary" size="sm" onClick={() => setConfirmResign(true)}>
              <Flag /> Resign
            </Button>
          </>
        )}
      </div>
      <Dialog open={confirmResign} onOpenChange={setConfirmResign}>
        <DialogContent title="Resign this game?" description="Your opponent wins.">
          <div className="flex justify-end gap-2">
            <DialogClose asChild>
              <Button variant="secondary">Keep playing</Button>
            </DialogClose>
            <Button
              variant="danger"
              onClick={() => {
                setConfirmResign(false)
                void run('game:resign')
              }}
            >
              Resign
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}

/** Rematch offer / accept, after the game. */
export function RematchControls({ s }: { s: GameState }) {
  const run = useGameCommand(s.gameId)
  const { socket } = useSocket()
  const router = useRouter()
  const you = s.you
  if (!you) return null
  const theyOffered = s.rematchOfferBy !== undefined && s.rematchOfferBy !== you
  const youOffered = s.rematchOfferBy === you
  const accept = async () => {
    const res = await sendCommand(socket, 'game:rematch:accept', { gameId: s.gameId })
    if (!res.ok) return toast.error(errorText(res.code, res.message))
    router.push(`/game/${res.gameId}`)
  }
  if (theyOffered)
    return (
      <div className="flex gap-2">
        <Button onClick={accept}>
          <RotateCcw /> Accept rematch
        </Button>
        <Button variant="secondary" onClick={() => run('game:rematch:decline')}>
          Decline
        </Button>
      </div>
    )
  return (
    <Button variant="secondary" disabled={youOffered} onClick={() => run('game:rematch:offer')}>
      <RotateCcw /> {youOffered ? 'Rematch offered' : 'Rematch'}
    </Button>
  )
}
