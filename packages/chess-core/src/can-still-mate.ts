/**
 * Mating-material rules, ported from Lichess's scalachess (MIT licence):
 *   lichess-org/scalachess core/src/main/scala/InsufficientMatingMaterial.scala
 * Test vectors ported from:
 *   lichess-org/scalachess test-kit/src/test/scala/InsufficientMatingMaterialTest.scala
 *
 * Works on the piece placement only (no legality check), so it also handles the
 * odd positions in Lichess's own test set.
 *
 * KNOWN DEVIATION FROM STRICT FIDE 6.9 (kept on purpose to match Lichess; parity item in
 * docs/research/chesscom-parity.md): Lichess treats K+N vs K+Q(s) and K+B vs K+R as "cannot mate",
 * although helpmates exist (e.g. White Kg6 Be5 vs Black Kh8 Rg8 is mate). So a flag by the side with
 * the rook/queen is a draw here, where a strict arbiter would score it as a loss.
 */
import type { Colour } from './types.js'

type Role = 'p' | 'n' | 'b' | 'r' | 'q' | 'k'

interface PlacedPiece {
  colour: Colour
  role: Role
  /** 0 = a, 7 = h */
  file: number
  /** 0 = rank 1, 7 = rank 8 */
  rank: number
}

export function parsePlacement(fen: string): PlacedPiece[] {
  const placement = fen.trim().split(/\s+/)[0] ?? ''
  const ranks = placement.split('/')
  if (ranks.length !== 8) throw new Error(`Bad FEN placement: ${placement}`)
  const pieces: PlacedPiece[] = []
  ranks.forEach((row, i) => {
    const rank = 7 - i
    let file = 0
    for (const ch of row) {
      if (/[1-8]/.test(ch)) {
        file += Number(ch)
        continue
      }
      const lower = ch.toLowerCase()
      if (!'pnbrqk'.includes(lower)) throw new Error(`Bad FEN piece: ${ch}`)
      pieces.push({ colour: ch === lower ? 'b' : 'w', role: lower as Role, file, rank })
      file += 1
    }
    if (file !== 8) throw new Error(`Bad FEN rank: ${row}`)
  })
  return pieces
}

/** a1 is dark: (file + rank) even → dark square. */
function isLightSquare(p: PlacedPiece): boolean {
  return (p.file + p.rank) % 2 === 1
}

/** At least two bishops on opposite square colours, whichever side they belong to. */
export function bishopsOnOppositeColours(pieces: PlacedPiece[]): boolean {
  const bishops = pieces.filter((p) => p.role === 'b')
  return bishops.some(isLightSquare) && bishops.some((b) => !isLightSquare(b))
}

/**
 * Neither side can ever mate: an automatic draw (`insufficient`).
 * scalachess `apply(board)`: kings and minors only, and either at most 3 pieces,
 * or kings and bishops only with all bishops on one square colour.
 */
export function isInsufficientMaterial(fen: string): boolean {
  const pieces = parsePlacement(fen)
  const kingsAndMinorsOnly = pieces.every((p) => p.role === 'k' || p.role === 'n' || p.role === 'b')
  if (!kingsAndMinorsOnly) return false
  if (pieces.length <= 3) return true
  const kingsAndBishopsOnly = pieces.every((p) => p.role === 'k' || p.role === 'b')
  return kingsAndBishopsOnly && !bishopsOnOppositeColours(pieces)
}

/**
 * True when `colour` has no mating material against this opponent (scalachess `apply(board, color)`):
 * - only a king, or
 * - king + exactly one knight, and the opponent has only king + queens, or
 * - king + bishop(s), and there are no bishops on opposite colours on the board
 *   and the opponent has no knights or pawns.
 */
export function hasInsufficientMatingMaterial(fen: string, colour: Colour): boolean {
  const pieces = parsePlacement(fen)
  const own = pieces.filter((p) => p.colour === colour)
  const opp = pieces.filter((p) => p.colour !== colour)
  const onlyOf = (list: PlacedPiece[], roles: Role[]) => list.every((p) => roles.includes(p.role))

  const onlyKing = onlyOf(own, ['k'])
  const kn =
    onlyOf(own, ['k', 'n']) && own.filter((p) => p.role === 'n').length === 1 && onlyOf(opp, ['k', 'q'])
  const kb =
    onlyOf(own, ['k', 'b']) &&
    !(bishopsOnOppositeColours(pieces) || opp.some((p) => p.role === 'n' || p.role === 'p'))
  return onlyKing || kn || kb
}

/**
 * Can `colour` still deliver mate by some legal sequence (helpmates included)?
 * Used on timeout and abandonment: when the opponent of the player who ran out
 * cannot mate, the game is a draw (`timeout_vs_insufficient`).
 */
export function canStillMate(fen: string, colour: Colour): boolean {
  return !hasInsufficientMatingMaterial(fen, colour)
}
