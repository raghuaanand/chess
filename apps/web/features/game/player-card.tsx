'use client'
import { Avatar, Clock, PresenceDot, RatingChip, cn } from '@chess/ui'
import type { PlayerInfo } from '@chess/protocol'

const GLYPH: Record<string, string> = { q: '♛', r: '♜', b: '♝', n: '♞', p: '♟', Q: '♕', R: '♖', B: '♗', N: '♘', P: '♙' }

export function PlayerCard({
  player,
  colour,
  ms,
  active,
  connected,
  captured,
  advantage,
  ratingDelta,
}: {
  player: PlayerInfo | null
  colour: 'w' | 'b'
  ms: number | null
  active: boolean
  connected?: boolean
  captured: string[]
  advantage: number
  ratingDelta?: number | null
}) {
  const name = player?.username ?? 'Computer'
  return (
    <div className="flex items-center gap-3" data-testid={`player-${colour}`}>
      <Avatar name={name} size={32} />
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <span className="truncate font-medium">{name}</span>
          {player ? <RatingChip rating={player.rating} provisional={player.provisional} /> : null}
          {ratingDelta !== null && ratingDelta !== undefined ? (
            <span className={cn('text-xs font-semibold tabular-nums', ratingDelta >= 0 ? 'text-success' : 'text-danger')}>
              {ratingDelta >= 0 ? '+' : ''}
              {ratingDelta}
            </span>
          ) : null}
          {connected !== undefined ? (
            <span className="flex items-center gap-1 text-xs text-muted">
              <PresenceDot status={connected ? 'online' : 'offline'} />
              {connected ? null : 'disconnected'}
            </span>
          ) : null}
        </div>
        <div className="h-4 text-sm leading-4 text-muted" aria-label="Captured pieces">
          {captured.map((p, i) => (
            <span key={i}>{GLYPH[p]}</span>
          ))}
          {advantage > 0 ? <span className="ml-1 text-xs">+{advantage}</span> : null}
        </div>
      </div>
      {ms !== null ? <Clock ms={ms} active={active} label={`${colour === 'w' ? 'White' : 'Black'} clock`} /> : null}
    </div>
  )
}
