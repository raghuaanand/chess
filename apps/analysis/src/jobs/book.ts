/** EPD = first four FEN fields (placement, side, castling, en passant). Used for opening-book lookups. */
export function epd(fen: string): string {
  return fen.split(' ').slice(0, 4).join(' ')
}

/**
 * Number of leading plies that stay in the opening book: ply i is "in book" when the position
 * AFTER move i is a known opening position. Stops at the first miss. Capped at 20 plies (spec 06).
 */
export function countBookPlies(fensAfter: string[], isKnown: (epd: string) => boolean, cap = 20): number {
  let n = 0
  for (const fen of fensAfter.slice(0, cap)) {
    if (!isKnown(epd(fen))) break
    n++
  }
  return n
}
