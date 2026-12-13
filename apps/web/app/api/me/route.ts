import { db } from '@chess/db'
import { rest } from '@chess/protocol'
import { errorResponse, okResponse, withUser } from '@/lib/server/http'
import { ratingSnapshots } from '@/lib/server/users'

export const GET = withUser(async (_req, user) => {
  const row = await db().user.findUnique({
    where: { id: user.id },
    include: { profile: true, ratings: true },
  })
  if (!row) return errorResponse('UNAUTHORIZED')
  return okResponse(rest.MeResponse, {
    userId: row.id,
    username: row.displayUsername ?? row.username ?? '',
    email: row.email,
    emailVerified: row.emailVerified,
    onboardingLevel: row.profile?.onboardingLevel ?? null,
    profile: {
      displayName: row.profile?.displayName ?? null,
      country: row.profile?.country ?? null,
      bio: row.profile?.bio ?? null,
      avatarUrl: row.profile?.avatarUrl ?? null,
    },
    ratings: ratingSnapshots(row.ratings),
  })
})
