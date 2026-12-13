export type Colour = 'w' | 'b'

export type Result = '1-0' | '0-1' | '1/2-1/2'

/** Game end reasons. Exact codes from docs/features/04-live-game.md. */
export type Termination =
  | 'checkmate'
  | 'resign'
  | 'timeout'
  | 'timeout_vs_insufficient'
  | 'stalemate'
  | 'insufficient'
  | 'repetition'
  | 'fifty_moves'
  | 'agreement'
  | 'abandoned'
  | 'aborted'

export interface GameEnd {
  /** null only for `aborted` (no result). */
  result: Result | null
  termination: Termination
  /** Winner colour, null for draws and aborts. */
  winner: Colour | null
}

export const STARTING_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'

export function other(c: Colour): Colour {
  return c === 'w' ? 'b' : 'w'
}

export function winFor(c: Colour): Result {
  return c === 'w' ? '1-0' : '0-1'
}
