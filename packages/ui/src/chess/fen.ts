/** Tiny FEN helpers for rendering (no rules — rules live in @chess/chess-core). */
export type PieceCode = `${'w' | 'b'}${'P' | 'N' | 'B' | 'R' | 'Q' | 'K'}`

export function piecesFromFen(fen: string): Map<string, PieceCode> {
  const out = new Map<string, PieceCode>()
  const rows = (fen.split(' ')[0] ?? '').split('/')
  rows.forEach((row, r) => {
    let file = 0
    for (const ch of row) {
      if (/\d/.test(ch)) {
        file += Number(ch)
        continue
      }
      const colour = ch === ch.toUpperCase() ? 'w' : 'b'
      const sq = `${'abcdefgh'[file]}${8 - r}`
      out.set(sq, `${colour}${ch.toUpperCase()}` as PieceCode)
      file++
    }
  })
  return out
}

export function sideToMove(fen: string): 'w' | 'b' {
  return fen.split(' ')[1] === 'b' ? 'b' : 'w'
}

/** Square of the king of `colour`, or null. */
export function kingSquare(fen: string, colour: 'w' | 'b'): string | null {
  for (const [sq, p] of piecesFromFen(fen)) if (p === `${colour}K`) return sq
  return null
}
