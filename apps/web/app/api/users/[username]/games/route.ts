import { Result, Termination, rest, type TimeControl } from '@chess/protocol'
import { errorResponse, okResponse, parseQuery } from '@/lib/server/http'
import { loadRecentGames, userIdByUsername } from '@/lib/server/profiles'
import { displayName } from '@/lib/server/users'

export async function GET(req: Request, { params }: { params: Promise<{ username: string }> }) {
  const { username } = await params
  const query = parseQuery(req, rest.GameHistoryQuery)
  if (!query) return errorResponse('INVALID_PAYLOAD')
  const userId = await userIdByUsername(username)
  if (!userId) return errorResponse('NOT_FOUND')
  const { games, nextCursor } = await loadRecentGames(userId, query)
  const player = (u: { id: string; username: string | null; displayUsername: string | null } | null, rating: number | null) => ({
    userId: u?.id ?? 'deleted',
    username: u ? displayName(u) : 'deleted',
    rating: rating ?? 0,
    provisional: false,
  })
  return okResponse(rest.GameHistoryResponse, {
    games: games.flatMap((g) => {
      const tc: TimeControl | null =
        g.daysPerMove != null
          ? { kind: 'daily', daysPerMove: g.daysPerMove }
          : g.baseMs != null
            ? { kind: 'live', baseMs: g.baseMs, incrementMs: g.incrementMs ?? 0 }
            : null
      const result = Result.safeParse(g.result)
      const termination = Termination.safeParse(g.termination)
      if (!tc || !g.category || !result.success || !termination.success || !g.endedAt) return []
      return [
        {
          gameId: g.id,
          white: player(g.white, g.whiteRatingBefore),
          black: player(g.black, g.blackRatingBefore),
          timeControl: tc,
          category: g.category,
          rated: g.rated,
          result: result.data,
          termination: termination.data,
          endedAt: g.endedAt.toISOString(),
          source: g.source,
        },
      ]
    }),
    nextCursor,
  })
}
