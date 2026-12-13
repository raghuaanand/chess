import 'server-only'
import { betterAuth } from 'better-auth'
import { prismaAdapter } from 'better-auth/adapters/prisma'
import { username } from 'better-auth/plugins'
import { nextCookies } from 'better-auth/next-js'
import { db } from '@chess/db'
import { Username } from '@chess/protocol'
import { env } from '../env'

function createAuth() {
  const google = env.google()
  return betterAuth({
    baseURL: env.authUrl,
    database: prismaAdapter(db(), { provider: 'postgresql' }),
    emailAndPassword: { enabled: true, minPasswordLength: 10, maxPasswordLength: 128 },
    socialProviders: google ? { google } : {},
    plugins: [
      // Stores `username` lower-cased (unique, case-insensitive) and `displayUsername` with the original case (spec 01).
      username({
        minUsernameLength: 3,
        maxUsernameLength: 20,
        usernameValidator: (u) => Username.safeParse(u).success,
      }),
      nextCookies(),
    ],
    rateLimit: {
      enabled: true,
      window: 60,
      max: 100,
      customRules: {
        // AUTH_SIGNUP_RATE_MAX raises the per-IP sign-up limit for local e2e runs (default 5 an hour).
        '/sign-up/email': { window: 3600, max: Number(process.env['AUTH_SIGNUP_RATE_MAX'] ?? 5) || 5 },
        '/sign-in/email': { window: 900, max: 10 },
      },
    },
  })
}

let instance: ReturnType<typeof createAuth> | undefined

/** Lazily created so `next build` doesn't need a database connection. */
export function getAuth(): ReturnType<typeof createAuth> {
  instance ??= createAuth()
  return instance
}
