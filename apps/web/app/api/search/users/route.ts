import { db } from '@chess/db'
import { rest } from '@chess/protocol'
import { errorResponse, okResponse, parseQuery, withUser } from '@/lib/server/http'
import { rateLimit } from '@/lib/server/redis'
import { prefixPattern } from '@/lib/server/friend-ids'
import { blockedIdsOf, friendIdsOf, orderSearchResults, toCards, userCardSelect } from '@/lib/server/users'

/** Spec 02 search: case-insensitive username prefix, min 2 chars, max 20 results, blocked users hidden. */
export const GET = withUser(async (req, user) => {
  const query = parseQuery(req, rest.SearchUsersQuery)
  if (!query) return errorResponse('INVALID_PAYLOAD')
  if (!(await rateLimit(`search:${user.id}`, 30, 60))) return errorResponse('RATE_LIMITED')
  if (query.q.length < 2) return okResponse(rest.SearchUsersResponse, { users: [] })

  const [blocked, friends] = await Promise.all([blockedIdsOf(user.id), friendIdsOf(user.id)])
  const ids = await db().$queryRaw<{ id: string }[]>`
    SELECT id FROM "user"
    WHERE username LIKE ${prefixPattern(query.q)} ESCAPE '\\'
      AND id <> ${user.id}
    ORDER BY username
    LIMIT 60`
  const visible = ids.map((r) => r.id).filter((id) => !blocked.has(id))
  const rows = await db().user.findMany({ where: { id: { in: visible } }, select: userCardSelect })
  const cards = orderSearchResults(await toCards(rows, friends), query.q).slice(0, 20)
  return okResponse(rest.SearchUsersResponse, { users: cards })
})
