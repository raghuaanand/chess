/** Pure parsing of Stockfish UCI output. Scores here are from the SIDE TO MOVE; see analyse.ts for White POV. */

export type EngineScore = { cp?: number; mate?: number; wdl?: [number, number, number] }

export type InfoLine = EngineScore & {
  depth: number
  multipv: number
  pv: string[]
  nodes?: number
  bound?: 'lowerbound' | 'upperbound'
}

const num = (s: string | undefined): number | undefined => (s === undefined ? undefined : Number(s))

/** Parse one `info` line. Returns null for lines without a score+pv (currmove, string, hashfull-only lines). */
export function parseInfo(line: string): InfoLine | null {
  if (!line.startsWith('info ')) return null
  const t = line.split(/\s+/)
  const out: Partial<InfoLine> = { multipv: 1 }
  for (let i = 1; i < t.length; i++) {
    const k = t[i]
    switch (k) {
      case 'depth':
        out.depth = num(t[++i])
        break
      case 'multipv':
        out.multipv = num(t[++i])
        break
      case 'nodes':
        out.nodes = num(t[++i])
        break
      case 'score': {
        const kind = t[++i]
        const v = num(t[++i])
        if (kind === 'cp') out.cp = v
        else if (kind === 'mate') out.mate = v
        const maybeBound = t[i + 1]
        if (maybeBound === 'lowerbound' || maybeBound === 'upperbound') {
          out.bound = maybeBound
          i++
        }
        break
      }
      case 'wdl':
        out.wdl = [Number(t[i + 1]), Number(t[i + 2]), Number(t[i + 3])]
        i += 3
        break
      case 'pv':
        out.pv = t.slice(i + 1)
        i = t.length
        break
      default:
        break
    }
  }
  if (out.depth === undefined || !out.pv || (out.cp === undefined && out.mate === undefined)) return null
  return out as InfoLine
}

export function parseBestMove(line: string): { best: string | null; ponder?: string } | null {
  if (!line.startsWith('bestmove')) return null
  const [, best, , ponder] = line.trim().split(/\s+/)
  return { best: best && best !== '(none)' ? best : null, ...(ponder ? { ponder } : {}) }
}

/** Keep the last exact (non-bound) line for each multipv, as they arrive. */
export class InfoCollector {
  private readonly lines = new Map<number, InfoLine>()
  push(line: string): void {
    const info = parseInfo(line)
    if (!info || info.bound) return
    this.lines.set(info.multipv, info)
  }
  result(): InfoLine[] {
    return [...this.lines.values()].sort((a, b) => a.multipv - b.multipv)
  }
}

/** Flip a side-to-move score to White's point of view. */
export function toWhitePov(sideToMove: 'w' | 'b', s: EngineScore): EngineScore {
  if (sideToMove === 'w') return { ...s }
  const out: EngineScore = {}
  if (s.cp !== undefined) out.cp = -s.cp
  if (s.mate !== undefined) out.mate = -s.mate
  if (s.wdl) out.wdl = [s.wdl[2], s.wdl[1], s.wdl[0]]
  return out
}
