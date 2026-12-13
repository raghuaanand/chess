import type { EngineLine } from '@chess/review'
import type { Engine, GoLimit } from './engine.js'
import { toWhitePov, type InfoLine } from './uci.js'

export const CP_CEILING = 1000

export type WhiteLine = EngineLine & { depth: number; wdl?: [number, number, number] }

/** Convert engine lines (side-to-move POV) to White POV. The ONLY place this conversion happens. */
export function linesToWhite(sideToMove: 'w' | 'b', lines: InfoLine[]): WhiteLine[] {
  return lines.map((l) => {
    const s = toWhitePov(sideToMove, l)
    return {
      uci: l.pv[0] ?? '',
      pv: l.pv,
      cp: s.cp ?? null,
      mate: s.mate ?? null,
      depth: l.depth,
      ...(s.wdl ? { wdl: s.wdl } : {}),
    }
  })
}

/** cp clamped to ±1000, mate mapped to the ceiling (White POV). Mate 0 = side to move is mated. */
export function clampCp(line: { cp?: number | null; mate?: number | null }, sideToMove: 'w' | 'b'): number {
  if (line.mate !== undefined && line.mate !== null) {
    if (line.mate === 0) return sideToMove === 'w' ? -CP_CEILING : CP_CEILING
    return line.mate > 0 ? CP_CEILING : -CP_CEILING
  }
  return Math.max(-CP_CEILING, Math.min(CP_CEILING, line.cp ?? 0))
}

export async function analysePosition(
  engine: Engine,
  fen: string,
  sideToMove: 'w' | 'b',
  limit: GoLimit,
  multipv = 1,
): Promise<{ bestmove: string | null; lines: WhiteLine[] }> {
  const r = await engine.search({ fen, limit, multipv })
  return { bestmove: r.bestmove, lines: linesToWhite(sideToMove, r.lines) }
}
