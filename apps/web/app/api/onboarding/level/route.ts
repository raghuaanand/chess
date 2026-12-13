import { db } from '@chess/db'
import { rest } from '@chess/protocol'
import { initialRatings } from '@chess/rating'
import { errorResponse, okResponse, readJson, withUser } from '@/lib/server/http'
import { CATEGORY_ORDER, ratingSnapshots } from '@/lib/server/users'

/** Spec 01: pick a level once → four provisional ratings (RD 350). Skip = beginner (the client sends it). */
export const POST = withUser(async (req, user) => {
  const body = await readJson(req, rest.OnboardingLevelRequest)
  if (!body) return errorResponse('INVALID_PAYLOAD')
  const start = initialRatings(body.level)
  const created = await db().$transaction(async (tx) => {
    const existing = await tx.profile.findUnique({ where: { userId: user.id }, select: { onboardingLevel: true } })
    if (existing?.onboardingLevel) return null
    await tx.profile.upsert({
      where: { userId: user.id },
      create: { userId: user.id, onboardingLevel: body.level },
      update: { onboardingLevel: body.level },
    })
    await tx.rating.createMany({
      data: CATEGORY_ORDER.map((category) => ({
        userId: user.id,
        category,
        rating: start[category].rating,
        rd: Math.round(start[category].rd),
        gamesPlayed: 0,
        provisional: true,
      })),
      skipDuplicates: true,
    })
    return tx.rating.findMany({ where: { userId: user.id } })
  })
  if (!created) return errorResponse('ONBOARDING_ALREADY_DONE')
  return okResponse(rest.OnboardingLevelResponse, { ratings: ratingSnapshots(created) })
})
