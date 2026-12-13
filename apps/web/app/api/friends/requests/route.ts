import { rest } from '@chess/protocol'
import { errorResponse, okResponse, readJson, withUser } from '@/lib/server/http'
import { sendRequest } from '@/lib/server/friends'
import { rateLimit } from '@/lib/server/redis'

export const POST = withUser(async (req, user) => {
  const body = await readJson(req, rest.FriendRequestCreate)
  if (!body) return errorResponse('INVALID_PAYLOAD')
  if (!(await rateLimit(`friend-req:${user.id}`, 30, 3600))) return errorResponse('RATE_LIMITED')
  const r = await sendRequest(user.id, body.username)
  switch (r.kind) {
    case 'not_found':
      return errorResponse('NOT_FOUND')
    case 'self':
      return errorResponse('NOT_ALLOWED', 'You cannot add yourself')
    case 'limit':
      return errorResponse('NOT_ALLOWED', 'Friend limit reached')
    default:
      return okResponse(rest.FriendRequestCreateResponse, { requestId: r.requestId }, r.kind === 'created' ? 201 : 200)
  }
})
