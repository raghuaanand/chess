import { rest } from '@chess/protocol'
import { okResponse, withUser } from '@/lib/server/http'
import { signLiveToken } from '@/lib/server/live-token'

/** Spec 01: issues the 10-minute live token for apps/realtime. `expiresAt` is epoch ms. */
export const POST = withUser(async (_req, user) => okResponse(rest.LiveTokenResponse, await signLiveToken(user)))
