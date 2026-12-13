import { loadRootEnv } from '@chess/env'
import { PrismaPg } from '@prisma/adapter-pg'
import { PrismaClient } from './generated/prisma/client.js'

let client: PrismaClient | undefined

/**
 * One PrismaClient per process. Loads the repo-root .env first (overriding a machine-wide DATABASE_URL
 * that may point at another project's database; see @chess/env), then reads DATABASE_URL.
 */
export function db(): PrismaClient {
  if (!client) {
    loadRootEnv()
    const url = process.env['DATABASE_URL']
    if (!url) throw new Error('DATABASE_URL is not set')
    client = new PrismaClient({ adapter: new PrismaPg({ connectionString: url }) })
  }
  return client
}
