/** Side to move / colour, as everywhere in the repo. */
export type Colour = 'w' | 'b'

/**
 * An engine evaluation from **White's point of view**.
 * - `cp`: centipawns (positive = good for White). Ignored when `mate` is set.
 * - `mate`: signed mate distance; > 0 means White mates, < 0 means Black mates.
 *   For a position that is already checkmate on the board use ±1 with the winner's sign.
 * - `wdl`: engine WDL in per mille (0..1000 each, summing to 1000), White POV
 *   (`w` = White wins, `d` = draw, `l` = White loses).
 */
export interface EngineEval {
  cp?: number | null
  mate?: number | null
  wdl?: { w: number; d: number; l: number } | null
}

/** Outcome probabilities for the game: White wins, draw, Black wins. Sum to 1. */
export interface Outcome {
  w: number
  d: number
  b: number
}

export type TimeCategory = 'bullet' | 'blitz' | 'rapid' | 'daily'

/** Everything the predictor may use about a position. Times are integer ms. */
export interface PredictionInput {
  eval: EngineEval
  /** FEN of the position (only the piece placement field is read). */
  fen: string
  /** Half-moves played so far (0-based ply of the position). */
  ply: number
  sideToMove: Colour
  ratingWhite: number
  ratingBlack: number
  /** Remaining clock times; omit for daily games or untimed practice. */
  remainingMs?: { w: number; b: number } | null
  baseMs?: number
  incrementMs?: number
  category?: TimeCategory
}

export interface Prediction extends Outcome {
  /** Which method produced it: 'v1' baseline or the model's `name@version`. */
  modelVersion: string
}
