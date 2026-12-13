/**
 * Rating constants. Source of truth: docs/decisions/ADR-0005-rating-system.md.
 * Every change needs a before/after example table in the PR (packages/rating/CLAUDE.md).
 */
export type Category = 'bullet' | 'blitz' | 'rapid' | 'daily'
export const CATEGORIES: readonly Category[] = ['bullet', 'blitz', 'rapid', 'daily']

export interface RatingParams {
  /** Starting RD and the maximum RD. */
  rdMax: number
  /** RD floor once established (>= provisionalGames rated games). */
  rdMinEstablished: number
  /** RD floor while provisional, so early games keep moving the rating. */
  rdMinProvisional: number
  /** RD growth per inactive day: sqrt((350² − 50²) / 365) = 18.13, rounded per ADR-0005. */
  c: number
  /** Ratings never go below this. */
  ratingFloor: number
  /** Rated games in a category before the rating stops being provisional (owner decision: 5). */
  provisionalGames: number
}

export const DEFAULT_PARAMS: Readonly<RatingParams> = Object.freeze({
  rdMax: 350,
  rdMinEstablished: 50,
  rdMinProvisional: 150,
  c: 18.1,
  ratingFloor: 100,
  provisionalGames: 5,
})

/** Glicko q = ln(10) / 400. */
export const Q = Math.LN10 / 400
