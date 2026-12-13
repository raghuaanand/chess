import { Chess, type Square } from 'chess.js'

const VALUE: Record<string, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 }

export function parseUci(uci: string): { from: Square; to: Square; promotion?: string } {
  const from = uci.slice(0, 2) as Square
  const to = uci.slice(2, 4) as Square
  const promotion = uci.length > 4 ? uci.slice(4, 5) : undefined
  return promotion ? { from, to, promotion } : { from, to }
}

/** Material of `colour` minus the opponent's (P1 N3 B3 R5 Q9). */
export function materialBalance(chess: Chess, colour: 'w' | 'b'): number {
  let bal = 0
  for (const row of chess.board())
    for (const sq of row) {
      if (!sq) continue
      const v = VALUE[sq.type] ?? 0
      bal += sq.color === colour ? v : -v
    }
  return bal
}

/**
 * How much material the mover gives up for good by `uci`, judged by playing the engine's best
 * reply line (`replyPv`) for up to `horizonPlies` plies (skill game-review/classifications/brilliant.md).
 * Counts only when the mover loses a non-pawn piece along the way (pawn sacrifices don't count).
 * If the line stops right after the opponent captured and the next PV move is the mover's recapture,
 * that recapture is played too, so a plain trade isn't mistaken for a sacrifice.
 * Returns 0 when it is not a sacrifice, or when the moves can't be replayed.
 */
export function sacrificePoints(fenBefore: string, uci: string, replyPv: readonly string[], horizonPlies: number): number {
  let chess: Chess
  try {
    chess = new Chess(fenBefore)
  } catch {
    return 0
  }
  const mover = chess.turn()
  const start = materialBalance(chess, mover)
  let lostNonPawn = false
  try {
    chess.move(parseUci(uci))
    const line = replyPv.slice(0, horizonPlies)
    let lastWasOpponentCapture = false
    for (const m of line) {
      const res = chess.move(parseUci(m))
      lastWasOpponentCapture = res.color !== mover && !!res.captured
      if (res.color !== mover && res.captured && res.captured !== 'p') lostNonPawn = true
    }
    const next = replyPv[line.length]
    if (lastWasOpponentCapture && next) {
      const res = chess.move(parseUci(next))
      if (res.color !== mover || !res.captured) chess.undo()
    }
  } catch {
    return 0
  }
  const drop = start - materialBalance(chess, mover)
  return lostNonPawn && drop > 0 ? drop : 0
}
