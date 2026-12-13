import { PrismaPg } from '@prisma/adapter-pg'
import { PrismaClient } from './generated/prisma/client.js'

let client: PrismaClient | undefined

/** One PrismaClient per process. Reads DATABASE_URL from the environment. */
export function db(): PrismaClient {
  if (!client) {
    const url = process.env['DATABASE_URL']
    if (!url) throw new Error('DATABASE_URL is not set')
    client = new PrismaClient({ adapter: new PrismaPg({ connectionString: url }) })
  }
  return client
}
