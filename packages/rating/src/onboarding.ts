import { CATEGORIES, DEFAULT_PARAMS, type Category, type RatingParams } from './params.js'
import type { RatingState } from './types.js'

export type OnboardingLevel = 'new' | 'beginner' | 'intermediate' | 'advanced'

/**
 * Sign-up level → starting rating (all categories). Spec 01; owner approved the defaults 2026-12-13.
 * PARITY: unconfirmed against Chess.com — see docs/research/chesscom-parity.md.
 * Changing these never changes existing players.
 */
export const ONBOARDING_LEVELS: Readonly<Record<OnboardingLevel, { label: string; description: string; rating: number }>> =
  Object.freeze({
    new: { label: 'New to chess', description: "I'm learning how the pieces move", rating: 400 },
    beginner: { label: 'Beginner', description: 'I know the rules and play casually', rating: 800 },
    intermediate: { label: 'Intermediate', description: 'I play regularly and know basic tactics', rating: 1200 },
    advanced: { label: 'Advanced', description: 'I play in clubs or tournaments', rating: 1600 },
  })

/** Skipping onboarding counts as Beginner (spec 01). */
export const DEFAULT_LEVEL: OnboardingLevel = 'beginner'

export function initialRating(level: OnboardingLevel = DEFAULT_LEVEL, params: RatingParams = DEFAULT_PARAMS): RatingState {
  return { rating: ONBOARDING_LEVELS[level].rating, rd: params.rdMax, gamesPlayed: 0 }
}

/** One starting rating per category. */
export function initialRatings(
  level: OnboardingLevel = DEFAULT_LEVEL,
  params: RatingParams = DEFAULT_PARAMS,
): Record<Category, RatingState> {
  return Object.fromEntries(CATEGORIES.map((c) => [c, initialRating(level, params)])) as Record<Category, RatingState>
}
