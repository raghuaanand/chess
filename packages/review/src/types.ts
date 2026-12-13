export type Colour = 'w' | 'b'

/** Move classes (spec 06). Lower-case names match the `--class-*` design tokens. */
export const CLASSIFICATIONS = [
  'brilliant',
  'great',
  'best',
  'excellent',
  'good',
  'book',
  'inaccuracy',
  'mistake',
  'miss',
  'blunder',
  'forced',
] as const
export type Classification = (typeof CLASSIFICATIONS)[number]

/**
 * One engine line (MultiPV entry) for a position. Scores are from **White's point of view**
 * (apps/analysis converts from the engine's side-to-move scores with `toWhitePov`).
 */
export interface EngineLine {
  /** First move of the line, UCI. */
  uci: string
  /** Full principal variation in UCI, starting with `uci`. */
  pv: string[]
  cp?: number | null
  mate?: number | null
}

/** Engine analysis of one position. `lines` are sorted best-first for the side to move. */
export interface PositionAnalysis {
  lines: EngineLine[]
  /** Set when the position is game over on the board (no engine lines then). */
  terminal?: 'checkmate' | 'draw'
}

export interface ReviewInput {
  initialFen: string
  /** Moves actually played, UCI (e.g. `e2e4`, `e7e8q`). */
  moves: string[]
  /** Analysis of every position: index i = position before move i; last = final position. */
  positions: PositionAnalysis[]
  /** How many leading plies are in our opening book (computed by apps/analysis). */
  bookPlies?: number
  /** Games from a custom FEN never get Book (spec 06). */
  startedFromCustomFen?: boolean
  /** Final result, used to find the move that decided the game. */
  result?: '1-0' | '0-1' | '1/2-1/2' | '*'
}

/** Everything the classifier needs about one move. EP values are for the mover (0..1). */
export interface MoveContext {
  ply: number
  mover: Colour
  /** EP before the move with best play (PV1). */
  epBefore: number
  /** EP after the played move. */
  epAfter: number
  /** max(0, epBefore − epAfter). */
  loss: number
  /** Played move equals the engine's top move. */
  isBest: boolean
  /** EP after the second-best engine move, if MultiPV ≥ 2. */
  pv2Ep: number | null
  /** Mover's EP before the opponent's previous move (for Miss). */
  epBeforeOpponentMove: number | null
  inBook: boolean
  isForced: boolean
  isRecapture: boolean
  /** Material (points) the mover gives up for good by this move, ≥ 0; non-pawn only (see material.ts). */
  sacrificePoints: number
  startedFromCustomFen: boolean
}

export interface ScoreWhitePov {
  cp?: number | null
  mate?: number | null
}

export interface MoveReview {
  ply: number
  colour: Colour
  uci: string
  san: string
  fenBefore: string
  /** null when the engine data for this move is missing. */
  classification: Classification | null
  epLoss: number | null
  epBefore: number | null
  epAfter: number | null
  /** Per-move accuracy (Lichess formula); null for forced moves or missing data. */
  accuracy: number | null
  best: { uci: string; san: string; line: string[] } | null
  /** Evaluation after the move, White POV. */
  evalAfter: ScoreWhitePov | null
  /** MultiPV lines of the position before the move (kept for Retry). */
  lines: EngineLine[]
}

export type KeyMomentLabel = 'brilliant' | 'missed-win' | 'blunder' | 'turning-point'

export interface KeyMoment {
  ply: number
  label: KeyMomentLabel
  /** Change in White's expected points caused by this move. */
  swing: number
  decisive: boolean
}

export type ClassCounts = Record<Classification, number>

export interface Review {
  thresholdsVersion: number
  moves: MoveReview[]
  accuracy: { w: number | null; b: number | null }
  /** Fewer than 6 plies: accuracy hidden ("Too short to rate"). */
  tooShort: boolean
  counts: { w: ClassCounts; b: ClassCounts }
  keyMoments: KeyMoment[]
  /** White's expected points for every position (moves + 1 entries); null where missing. */
  graph: (number | null)[]
}
