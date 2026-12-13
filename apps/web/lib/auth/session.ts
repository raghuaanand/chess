import 'server-only'
import { cache } from 'react'
import { headers } from 'next/headers'
import { redirect } from 'next/navigation'
import { db } from '@chess/db'
import { getAuth } from './server'

export type SessionUser = {
  id: string
  username: string
  displayUsername: string
  email: string
  emailVerified: boolean
  image: string | null
  onboarded: boolean
}

/** The signed-in user for this request, or null. Cached per request. */
export const getSessionUser = cache(async (): Promise<SessionUser | null> => {
  const session = await getAuth().api.getSession({ headers: await headers() })
  if (!session) return null
  const u = session.user as typeof session.user & { username?: string | null; displayUsername?: string | null }
  const profile = await db().profile.findUnique({ where: { userId: u.id }, select: { onboardingLevel: true } })
  const username = u.username ?? ''
  return {
    id: u.id,
    username,
    displayUsername: u.displayUsername ?? username,
    email: u.email,
    emailVerified: u.emailVerified,
    image: u.image ?? null,
    onboarded: Boolean(profile?.onboardingLevel),
  }
})

/** For pages: redirect to log-in (and then to onboarding) when needed. */
export async function requirePageUser(next: string): Promise<SessionUser> {
  const user = await getSessionUser()
  if (!user) redirect(`/login?next=${encodeURIComponent(next)}`)
  if (!user.onboarded) redirect('/onboarding')
  return user
}
