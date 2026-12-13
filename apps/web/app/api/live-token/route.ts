import { rest } from '@chess/protocol'
import { okResponse, withUser } from '@/lib/server/http'
import { signLiveToken } from '@/lib/server/live-token'

/** Same as POST /api/realtime/token; GET alias used by the socket provider. */
export const GET = withUser(async (_req, user) => okResponse(rest.LiveTokenResponse, await signLiveToken(user)))
