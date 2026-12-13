import type { NextConfig } from 'next'
import { loadRootEnv } from '@chess/env'

// Repo-root .env wins over the shell (the owner's shell exports DATABASE_URL/REDIS_URL for other projects).
loadRootEnv(new URL('.', import.meta.url).pathname)

const config: NextConfig = {
  // Our agent guidance lives in apps/web/CLAUDE.md; don't let `next dev` write AGENTS.md.
  agentRules: false,
  experimental: { agentUpgrade: false },
  // @chess/ui ships TypeScript source; the other workspace packages ship built dist/.
  transpilePackages: ['@chess/ui'],
  // Prisma (generated client + pg driver) and Redis stay as Node requires on the server.
  serverExternalPackages: ['@chess/db', '@prisma/client', '@prisma/adapter-pg', 'pg', 'ioredis', 'bullmq'],
  async redirects() {
    return [{ source: '/profile/:username', destination: '/u/:username', permanent: true }]
  },
}

export default config
