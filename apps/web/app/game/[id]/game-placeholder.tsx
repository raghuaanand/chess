'use client'
import * as React from 'react'
import { Board, Card, Clock } from '@chess/ui'
import { STANDARD_START_FEN } from '@chess/protocol'
import { legalMoves, newGame } from '@chess/chess-core'

/** Local demo board so the components can be seen before the live game screen exists. */
export function GamePlaceholder({ gameId }: { gameId: string }) {
  const [state] = React.useState(() => newGame(STANDARD_START_FEN))
  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,36rem)_1fr]">
      <div className="space-y-2">
        <Clock ms={300_000} active={false} label="Black clock" />
        <Board fen={state.fen} legalMoves={legalMoves(state)} onMove={() => undefined} />
        <Clock ms={300_000} active label="White clock" />
      </div>
      <Card>
        <p className="font-medium">Game {gameId}</p>
        <p className="mt-1 text-sm text-muted">The live game screen is coming next.</p>
      </Card>
    </div>
  )
}
