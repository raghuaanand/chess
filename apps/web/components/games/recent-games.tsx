import Link from 'next/link'
import { formatTimeControl } from '@chess/chess-core'
import { EmptyState } from '@chess/ui'
import type { GameRow } from '@/lib/server/profiles'
import { displayName } from '@/lib/server/users'

function outcome(g: GameRow, userId: string): { text: string; tone: string } {
  if (g.result === '1/2-1/2') return { text: 'Draw', tone: 'text-muted' }
  const won = (g.result === '1-0' && g.whiteId === userId) || (g.result === '0-1' && g.blackId === userId)
  return won ? { text: 'Won', tone: 'text-success' } : { text: 'Lost', tone: 'text-danger' }
}

/** Server-rendered list of finished games from one player's point of view. */
export function RecentGames({ games, userId }: { games: GameRow[]; userId: string }) {
  if (games.length === 0) return <EmptyState title="No games yet">Challenge a friend to play your first game.</EmptyState>
  return (
    <table className="w-full text-sm">
      <thead>
        <tr className="text-left text-xs uppercase tracking-wide text-muted">
          <th className="py-2 font-medium">Result</th>
          <th className="py-2 font-medium">Opponent</th>
          <th className="py-2 font-medium">Time</th>
          <th className="hidden py-2 font-medium sm:table-cell">Date</th>
          <th className="py-2" />
        </tr>
      </thead>
      <tbody>
        {games.map((g) => {
          const o = outcome(g, userId)
          const opp = g.whiteId === userId ? g.black : g.white
          const tc =
            g.daysPerMove != null
              ? formatTimeControl({ kind: 'daily', daysPerMove: g.daysPerMove })
              : formatTimeControl({ kind: 'live', baseMs: g.baseMs ?? 0, incrementMs: g.incrementMs ?? 0 })
          return (
            <tr key={g.id} className="border-t border-border">
              <td className={`py-2 font-medium ${o.tone}`}>{o.text}</td>
              <td className="py-2">
                {opp ? (
                  <Link href={`/u/${displayName(opp)}`} className="hover:underline">
                    {displayName(opp)}
                  </Link>
                ) : g.source === 'practice' ? (
                  'Computer'
                ) : (
                  'deleted user'
                )}
              </td>
              <td className="py-2 tabular-nums text-muted">
                {tc} {g.rated ? '' : '· casual'}
              </td>
              <td className="hidden py-2 text-muted sm:table-cell">{g.endedAt?.toLocaleDateString('en-GB')}</td>
              <td className="py-2 text-right">
                <Link href={`/review/${g.id}`} className="text-accent hover:underline">
                  Review
                </Link>
              </td>
            </tr>
          )
        })}
      </tbody>
    </table>
  )
}
