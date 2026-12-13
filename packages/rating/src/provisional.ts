import { DEFAULT_PARAMS, type RatingParams } from './params.js'

/** Provisional until `provisionalGames` (5) rated games in the category. Shown with a trailing "?". */
export const isProvisional = (gamesPlayed: number, params: RatingParams = DEFAULT_PARAMS): boolean =>
  gamesPlayed < params.provisionalGames

/** "812?" for provisional ratings, "812" otherwise (spec 01). */
export const formatRating = (rating: number, gamesPlayed: number, params: RatingParams = DEFAULT_PARAMS): string =>
  `${Math.round(rating)}${isProvisional(gamesPlayed, params) ? '?' : ''}`
