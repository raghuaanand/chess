/** A player's rating in one category, as stored. `rating` is an integer, `rd` has one decimal. */
export interface RatingState {
  rating: number
  rd: number
  /** Rated games finished in this category. */
  gamesPlayed: number
}

/** 1 = win, 0.5 = draw, 0 = loss (from the player's side). */
export type Score = 0 | 0.5 | 1

export interface GameResult {
  opponentRating: number
  /** Opponent RD before the game (after their own inactivity inflation). */
  opponentRd: number
  score: Score
}
