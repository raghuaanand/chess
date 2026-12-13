import { db, type Prisma } from '@chess/db'
import { rest } from '@chess/protocol'
import { errorResponse, okResponse, parseQuery, withUser } from '@/lib/server/http'
import { countPlies } from '@/features/practice/record'

const PAGE = 25

// GET /api/library/games?q&eco&minElo&cursor → 25 per page; cursor = offset (spec 07 library).
export const GET = withUser(async (req) => {
  const q = parseQuery(req, rest.LibrarySearchQuery)
  if (!q) return errorResponse('INVALID_PAYLOAD')
  const offset = q.cursor && /^\d+$/.test(q.cursor) ? Number(q.cursor) : 0
  const and: Prisma.LibraryGameWhereInput[] = []
  if (q.q) and.push({ OR: [{ white: { contains: q.q, mode: 'insensitive' } }, { black: { contains: q.q, mode: 'insensitive' } }] })
  if (q.eco) and.push({ eco: { startsWith: q.eco.toUpperCase() } })
  if (q.minElo) and.push({ OR: [{ whiteElo: { gte: q.minElo } }, { blackElo: { gte: q.minElo } }] })
  const rows = await db().libraryGame.findMany({
    where: and.length ? { AND: and } : {},
    orderBy: [{ whiteElo: { sort: 'desc', nulls: 'last' } }, { id: 'asc' }],
    skip: offset,
    take: PAGE + 1,
  })
  const games = rows.slice(0, PAGE).map((g) => ({
    libraryGameId: g.id,
    white: g.white,
    black: g.black,
    whiteElo: g.whiteElo,
    blackElo: g.blackElo,
    event: g.event,
    date: g.date,
    eco: g.eco,
    result: g.result ?? '*',
    plies: countPlies(g.pgn),
  }))
  return okResponse(rest.LibrarySearchResponse, { games, nextCursor: rows.length > PAGE ? String(offset + PAGE) : null })
})
