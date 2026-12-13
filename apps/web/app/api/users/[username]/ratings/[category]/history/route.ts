import { db } from '@chess/db'
import { rest } from '@chess/protocol'
import { errorResponse, okResponse, parseQuery } from '@/lib/server/http'
import { userIdByUsername } from '@/lib/server/profiles'

export async function GET(req: Request, { params }: { params: Promise<{ username: string; category: string }> }) {
  const p = rest.RatingHistoryParams.safeParse(await params)
  const query = parseQuery(req, rest.RatingHistoryQuery)
  if (!p.success || !query) return errorResponse('INVALID_PAYLOAD')
  const userId = await userIdByUsername(p.data.username)
  if (!userId) return errorResponse('NOT_FOUND')
  const rows = await db().ratingHistory.findMany({
    where: {
      userId,
      category: p.data.category,
      at: { ...(query.from ? { gte: new Date(query.from) } : {}), ...(query.to ? { lte: new Date(query.to) } : {}) },
    },
    orderBy: { at: 'asc' },
    take: 1000,
  })
  return okResponse(rest.RatingHistoryResponse, {
    points: rows.map((r) => ({ at: r.at.toISOString(), before: r.before, after: r.after, gameId: r.gameId })),
  })
}
