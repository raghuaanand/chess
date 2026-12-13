import { SignJWT } from 'jose'
import { describe, expect, it } from 'vitest'
import { LIVE_TOKEN_AUDIENCE, LIVE_TOKEN_ISSUER, verifyLiveToken } from './auth.js'

const secret = 'ab'.repeat(32)
const sign = (claims: Record<string, unknown>, { aud = LIVE_TOKEN_AUDIENCE, iss = LIVE_TOKEN_ISSUER, exp = '10m', key = secret } = {}) =>
  new SignJWT(claims).setProtectedHeader({ alg: 'HS256' }).setAudience(aud).setIssuer(iss).setIssuedAt().setExpirationTime(exp).sign(new TextEncoder().encode(key))

describe('verifyLiveToken', () => {
  it('accepts a valid token', async () => {
    const t = await sign({ sub: 'u1', username: 'alice' })
    expect(await verifyLiveToken(t, secret, Date.now())).toEqual({ userId: 'u1', username: 'alice' })
  })
  it('rejects wrong secret, audience, issuer, expiry and junk', async () => {
    expect(await verifyLiveToken(await sign({ sub: 'u1', username: 'a' }, { key: 'cd'.repeat(32) }), secret, Date.now())).toBeNull()
    expect(await verifyLiveToken(await sign({ sub: 'u1', username: 'a' }, { aud: 'other' }), secret, Date.now())).toBeNull()
    expect(await verifyLiveToken(await sign({ sub: 'u1', username: 'a' }, { iss: 'other' }), secret, Date.now())).toBeNull()
    expect(await verifyLiveToken(await sign({ sub: 'u1', username: 'a' }), secret, Date.now() + 11 * 60_000)).toBeNull()
    expect(await verifyLiveToken(await sign({ username: 'a' }), secret, Date.now())).toBeNull()
    expect(await verifyLiveToken('nope', secret, Date.now())).toBeNull()
    expect(await verifyLiveToken(undefined, secret, Date.now())).toBeNull()
  })
})
