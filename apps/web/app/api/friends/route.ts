import { rest } from '@chess/protocol'
import { okResponse, withUser } from '@/lib/server/http'
import { listFriends } from '@/lib/server/friends'

export const GET = withUser(async (_req, user) => okResponse(rest.FriendsResponse, await listFriends(user.id)))
