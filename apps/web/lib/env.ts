import 'server-only'
import { loadRootEnv } from '@chess/env'

// Server entry for env: the repo-root .env overrides the shell (see packages/env).
loadRootEnv()

function need(name: string): string {
  const v = process.env[name]
  if (!v) throw new Error(`${name} is not set (see .env.example)`)
  return v
}

export const env = {
  get liveTokenSecret() {
    return need('LIVE_TOKEN_SECRET')
  },
  get redisUrl() {
    return process.env['REDIS_URL'] ?? 'redis://localhost:6380'
  },
  get authUrl() {
    return process.env['BETTER_AUTH_URL'] ?? 'http://localhost:3000'
  },
  google(): { clientId: string; clientSecret: string } | null {
    const clientId = process.env['GOOGLE_CLIENT_ID']
    const clientSecret = process.env['GOOGLE_CLIENT_SECRET']
    return clientId && clientSecret ? { clientId, clientSecret } : null
  },
}
