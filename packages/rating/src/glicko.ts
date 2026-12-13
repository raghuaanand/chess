import { expectedScore, g } from './expected.js'
import { DEFAULT_PARAMS, Q, type RatingParams } from './params.js'
import type { GameResult, RatingState, Score } from './types.js'

/** Step 1: RD grows with inactivity, capped at rdMax. `days` may be fractional. */
export function inflateRd(rd: number, daysInactive: number, params: RatingParams = DEFAULT_PARAMS): number {
  const days = Math.max(0, daysInactive)
  return Math.min(Math.sqrt(rd * rd + params.c * params.c * days), params.rdMax)
}

/**
 * Raw Glicko-1 rating-period update (Glickman 1995), full floats, no floors or rounding.
 * Exported for tests against the paper and for daily games that may batch results.
 */
export function updateRatingPeriod(
  me: { rating: number; rd: number },
  results: readonly GameResult[],
): { rating: number; rd: number } {
  if (results.length === 0) return { rating: me.rating, rd: me.rd }
  let dInvSum = 0
  let deltaSum = 0
  for (const res of results) {
    const gj = g(res.opponentRd)
    const e = expectedScore(me.rating, res.opponentRating, res.opponentRd)
    dInvSum += gj * gj * e * (1 - e)
    deltaSum += gj * (res.score - e)
  }
  const dSquared = 1 / (Q * Q * dInvSum)
  const precision = 1 / (me.rd * me.rd) + 1 / dSquared
  return { rating: me.rating + (Q / precision) * deltaSum, rd: Math.sqrt(1 / precision) }
}

export interface UpdateOptions {
  /** Days since this player's previous rated game in the category (inactivity inflation). */
  daysInactive?: number
  params?: RatingParams
}

const roundRd = (rd: number) => Math.round(rd * 10) / 10

/**
 * Full update used by the app after a rated game (or a batch): inactivity → Glicko → floors → rounding.
 * Opponent values in `results` must be their pre-game rating and RD (after their own inflation).
 */
export function updateRating(player: RatingState, results: readonly GameResult[], opts: UpdateOptions = {}): RatingState {
  const params = opts.params ?? DEFAULT_PARAMS
  const rdBefore = inflateRd(player.rd, opts.daysInactive ?? 0, params)
  const raw = updateRatingPeriod({ rating: player.rating, rd: rdBefore }, results)
  const gamesPlayed = player.gamesPlayed + results.length
  const rdFloor = gamesPlayed < params.provisionalGames ? params.rdMinProvisional : params.rdMinEstablished
  return {
    rating: Math.max(params.ratingFloor, Math.round(raw.rating)),
    rd: roundRd(Math.min(params.rdMax, Math.max(rdFloor, raw.rd))),
    gamesPlayed,
  }
}

export interface ChangePreview {
  win: number
  draw: number
  loss: number
}

/** Integer rating change for player `a` against `b` for each result (challenge dialog, spec 02). */
export function ratingChangePreview(
  a: RatingState,
  b: RatingState,
  opts: { daysInactiveA?: number; daysInactiveB?: number; params?: RatingParams } = {},
): ChangePreview {
  const params = opts.params ?? DEFAULT_PARAMS
  const opponentRd = inflateRd(b.rd, opts.daysInactiveB ?? 0, params)
  const delta = (score: Score) =>
    updateRating(a, [{ opponentRating: b.rating, opponentRd, score }], {
      daysInactive: opts.daysInactiveA ?? 0,
      params,
    }).rating - a.rating
  return { win: delta(1), draw: delta(0.5), loss: delta(0) }
}

/** Rate one finished rated game for both players at once (white score 1 / 0.5 / 0). */
export function rateGame(
  white: RatingState,
  black: RatingState,
  whiteScore: Score,
  opts: { daysInactiveWhite?: number; daysInactiveBlack?: number; params?: RatingParams } = {},
): { white: RatingState; black: RatingState } {
  const params = opts.params ?? DEFAULT_PARAMS
  const wRd = inflateRd(white.rd, opts.daysInactiveWhite ?? 0, params)
  const bRd = inflateRd(black.rd, opts.daysInactiveBlack ?? 0, params)
  const blackScore = (1 - whiteScore) as Score
  return {
    white: updateRating({ ...white, rd: wRd }, [{ opponentRating: black.rating, opponentRd: bRd, score: whiteScore }], {
      params,
    }),
    black: updateRating({ ...black, rd: bRd }, [{ opponentRating: white.rating, opponentRd: wRd, score: blackScore }], {
      params,
    }),
  }
}
