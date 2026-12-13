import { Chess, type Square } from 'chess.js'
import { other, STARTING_FEN, type Colour } from './types.js'

export interface PlayedMove {
  uci: string
  san: string
  /** Position after the move. */
  fenAfter: string
  colour: Colour
  captured: boolean
  check: boolean
}

/**
 * The full state of a game, rebuilt from `initialFen + moves`.
 * Immutable: `tryMove` returns a new object.
 */
export interface GameState {
  readonly initialFen: string
  readonly fen: string
  /** UCI moves from the initial position. */
  readonly moves: readonly string[]
  readonly sans: readonly string[]
  /** Number of half-moves played (= moves.length). The next move has this ply. */
  readonly ply: number
  readonly sideToMove: Colour
  /** Position keys (FEN fields 1–4) for the initial position and after every move. */
  readonly positionKeys: readonly string[]
  readonly lastMove: PlayedMove | null
}

export type MoveError = 'BAD_UCI' | 'ILLEGAL' | 'PROMOTION_REQUIRED' | 'NOT_YOUR_TURN' | 'GAME_OVER'

export type TryMoveResult =
  | { ok: true; state: GameState; move: PlayedMove }
  | { ok: false; code: MoveError }

const UCI_RE = /^([a-h][1-8])([a-h][1-8])([qrbn])?$/

/**
 * Repetition key: piece placement, side to move, castling rights, en-passant square.
 * chess.js only writes the ep square when an ep capture is legal, which is exactly
 * the FIDE repetition rule.
 */
export function positionKey(fen: string): string {
  return fen.trim().split(/\s+/).slice(0, 4).join(' ')
}

export function newGame(initialFen: string = STARTING_FEN): GameState {
  const chess = new Chess(initialFen) // throws on an invalid FEN
  const fen = chess.fen()
  return {
    initialFen: fen,
    fen,
    moves: [],
    sans: [],
    ply: 0,
    sideToMove: chess.turn(),
    positionKeys: [positionKey(fen)],
    lastMove: null,
  }
}

/** Apply one UCI move. Does not check whether the game is already over (see `tryMove`). */
export function applyUci(state: GameState, uci: string): TryMoveResult {
  const m = UCI_RE.exec(uci)
  if (!m) return { ok: false, code: 'BAD_UCI' }
  const [, from, to, promotion] = m as unknown as [string, string, string, string | undefined]
  const chess = new Chess(state.fen)
  // Only generate moves for the moving piece: generating SAN for every legal move is the slow part.
  const candidates = chess.moves({ square: from as Square, verbose: true }).filter((mv) => mv.to === to)
  if (candidates.length === 0) return { ok: false, code: 'ILLEGAL' }
  const needsPromotion = candidates.some((mv) => mv.promotion !== undefined)
  if (needsPromotion && !promotion) return { ok: false, code: 'PROMOTION_REQUIRED' }
  if (!needsPromotion && promotion) return { ok: false, code: 'ILLEGAL' }
  const chosen = candidates.find((mv) => (mv.promotion ?? undefined) === (promotion ?? undefined))
  if (!chosen) return { ok: false, code: 'ILLEGAL' }
  chess.move({ from, to, ...(promotion ? { promotion } : {}) })
  const fenAfter = chess.fen()
  const move: PlayedMove = {
    uci,
    san: chosen.san,
    fenAfter,
    colour: state.sideToMove,
    captured: chosen.captured !== undefined,
    check: chess.inCheck(),
  }
  return {
    ok: true,
    move,
    state: {
      initialFen: state.initialFen,
      fen: fenAfter,
      moves: [...state.moves, uci],
      sans: [...state.sans, chosen.san],
      ply: state.ply + 1,
      sideToMove: other(state.sideToMove),
      positionKeys: [...state.positionKeys, positionKey(fenAfter)],
      lastMove: move,
    },
  }
}

/**
 * Rebuild a game from its start position and UCI move list.
 * Throws if a stored move is illegal (corrupt data), naming the ply.
 */
export function replay(initialFen: string, moves: readonly string[]): GameState {
  let state = newGame(initialFen)
  moves.forEach((uci, i) => {
    const r = applyUci(state, uci)
    if (!r.ok) throw new Error(`replay: move ${i} (${uci}) rejected: ${r.code}`)
    state = r.state
  })
  return state
}

/** Legal moves in UCI, promotions listed once per piece. */
export function legalMoves(state: GameState): string[] {
  return new Chess(state.fen)
    .moves({ verbose: true })
    .map((mv) => `${mv.from}${mv.to}${mv.promotion ?? ''}`)
}

export function inCheck(state: GameState): boolean {
  return new Chess(state.fen).inCheck()
}
