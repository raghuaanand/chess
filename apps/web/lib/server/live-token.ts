import 'server-only'
import { SignJWT } from 'jose'
import { env } from '../env'

export const LIVE_TOKEN = { audience: 'chess-realtime', issuer: 'chess-web', lifetimeSec: 600 } as const

/** Short-lived JWT the browser sends when connecting to apps/realtime (architecture.md). */
export async function signLiveToken(user: { id: string; username: string }, nowSec = Math.floor(Date.now() / 1000)) {
  const expiresAt = nowSec + LIVE_TOKEN.lifetimeSec
  const token = await new SignJWT({ username: user.username })
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject(user.id)
    .setAudience(LIVE_TOKEN.audience)
    .setIssuer(LIVE_TOKEN.issuer)
    .setIssuedAt(nowSec)
    .setExpirationTime(expiresAt)
    .sign(new TextEncoder().encode(env.liveTokenSecret))
  return { token, expiresAt: expiresAt * 1000 }
}
