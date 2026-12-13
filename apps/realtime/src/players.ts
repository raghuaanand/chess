import type { Category } from '@chess/chess-core'
import type { PlayerInfo } from '@chess/protocol'
import { DEFAULT_LEVEL, initialRating, isProvisional, type OnboardingLevel, type RatingState } from '@chess/rating'
import type { Ctx } from './ctx.js'

export interface PlayerRating extends RatingState {
  lastPlayedAt: Date | null
  /** True if no Rating row exists yet (created from the onboarding level on first rated game). */
  fresh: boolean
}

export async function ratingFor(ctx: Ctx, userId: string, category: Category): Promise<PlayerRating> {
  const row = await ctx.db.rating.findUnique({ where: { userId_category: { userId, category } } })
  if (row) return { rating: row.rating, rd: row.rd, gamesPlayed: row.gamesPlayed, lastPlayedAt: row.lastPlayedAt, fresh: false }
  const profile = await ctx.db.profile.findUnique({ where: { userId }, select: { onboardingLevel: true } })
  const level = (profile?.onboardingLevel ?? DEFAULT_LEVEL) as OnboardingLevel
  return { ...initialRating(level), lastPlayedAt: null, fresh: true }
}

export async function playerInfo(ctx: Ctx, userId: string, category: Category): Promise<PlayerInfo | null> {
  const user = await ctx.db.user.findUnique({ where: { id: userId }, select: { id: true, username: true, displayUsername: true } })
  if (!user) return null
  const r = await ratingFor(ctx, userId, category)
  return {
    userId: user.id,
    username: user.displayUsername ?? user.username ?? 'player',
    rating: Math.round(r.rating),
    provisional: isProvisional(r.gamesPlayed),
    rd: Math.max(0, Math.round(r.rd)),
  }
}
