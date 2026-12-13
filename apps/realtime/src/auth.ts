import { jwtVerify } from 'jose'

export const LIVE_TOKEN_AUDIENCE = 'chess-realtime'
export const LIVE_TOKEN_ISSUER = 'chess-web'

export interface LiveIdentity {
  userId: string
  username: string
}

/** Verify a live token issued by apps/web (HS256, 10-minute life). Returns null if invalid or expired. */
export async function verifyLiveToken(token: unknown, secret: string, nowMs: number): Promise<LiveIdentity | null> {
  if (typeof token !== 'string' || token.length > 4096 || !secret) return null
  try {
    const { payload } = await jwtVerify(token, new TextEncoder().encode(secret), {
      algorithms: ['HS256'],
      audience: LIVE_TOKEN_AUDIENCE,
      issuer: LIVE_TOKEN_ISSUER,
      currentDate: new Date(nowMs),
    })
    const username = payload['username']
    if (typeof payload.sub !== 'string' || !payload.sub || typeof username !== 'string') return null
    return { userId: payload.sub, username }
  } catch {
    return null
  }
}
