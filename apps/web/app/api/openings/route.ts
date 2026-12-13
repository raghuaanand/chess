import { db } from '@chess/db'
import { STARTING_FEN, replay } from '@chess/chess-core'
import { rest } from '@chess/protocol'
import { errorResponse, okResponse, parseQuery, withUser } from '@/lib/server/http'

// GET /api/openings?q= → up to 20 openings by name or ECO code (spec 07 start screen).
export const GET = withUser(async (req) => {
  const q = parseQuery(req, rest.OpeningsQuery)
  if (!q) return errorResponse('INVALID_PAYLOAD')
  const eco = /^[A-Ea-e]\d{0,2}$/.test(q.q) ? q.q.toUpperCase() : null
  const rows = await db().opening.findMany({
    where: eco ? { eco: { startsWith: eco } } : { name: { contains: q.q, mode: 'insensitive' } },
    orderBy: [{ eco: 'asc' }, { name: 'asc' }],
    take: 20,
    select: { eco: true, name: true, uci: true },
  })
  const openings = rows.map((r) => {
    const uci = r.uci.split(' ').filter(Boolean)
    return { eco: r.eco, name: r.name, uci, fen: replay(STARTING_FEN, uci).fen }
  })
  return okResponse(rest.OpeningsResponse, { openings })
})
