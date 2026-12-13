import { gameEnd, parsePgn, replay, validateFen } from '@chess/chess-core'

/** Mirrors realtime's PracticeRecord (apps/realtime/src/practice/store.ts). Web writes it on POST /api/practice. */
export interface PracticeRecordDoc {
  id: string
  userId: string
  initialFen: string
  moves: string[]
  sans: string[]
  userColour: 'w' | 'b'
  level: number
  mode: 'free' | 'replay'
  replay?: { realMoves: string[]; targetElo?: number; libraryGameId?: string; onBook: boolean }
  status: 'active'
  createdAt: number
  seed: number
}

/** A real game (or opening line) to start from: its first `ply` moves are kept as history. */
export type Source = {
  initialFen: string
  moves: string[]
  /** Elo of each side in the real game, if known (the computer imitates the other side's strength). */
  elo?: { w: number | null; b: number | null }
  libraryGameId?: string
}

export type BuildResult = { ok: true; doc: PracticeRecordDoc } | { ok: false; message: string }

export function sourceFromPgn(pgn: string): Source | null {
  try {
    const g = parsePgn(pgn)
    const num = (v: string | undefined) => (v && /^\d+$/.test(v) ? Number(v) : null)
    return { initialFen: g.initialFen, moves: g.moves, elo: { w: num(g.headers['WhiteElo']), b: num(g.headers['BlackElo']) } }
  } catch {
    return null
  }
}

export function sourceFromFen(fen: string): Source | null {
  return validateFen(fen).ok ? { initialFen: fen, moves: [] } : null
}

export function buildPracticeRecord(input: {
  id: string
  userId: string
  source: Source
  ply: number
  colour: 'w' | 'b'
  level: number
  mode: 'free' | 'replay'
  now: number
  seed: number
}): BuildResult {
  const { source } = input
  if (input.ply > source.moves.length) return { ok: false, message: `That game has only ${source.moves.length} half-moves` }
  let state
  try {
    state = replay(source.initialFen, source.moves.slice(0, input.ply))
  } catch {
    return { ok: false, message: 'Could not replay the moves' }
  }
  if (gameEnd(state)) return { ok: false, message: 'The game is already over in that position' }
  const sans = [...state.sans]
  const doc: PracticeRecordDoc = {
    id: input.id,
    userId: input.userId,
    initialFen: source.initialFen,
    moves: source.moves.slice(0, input.ply),
    sans,
    userColour: input.colour,
    level: input.level,
    mode: input.mode,
    status: 'active',
    createdAt: input.now,
    seed: input.seed,
  }
  if (input.mode === 'replay') {
    const other = input.colour === 'w' ? 'b' : 'w'
    const elo = source.elo?.[other] ?? null
    doc.replay = {
      realMoves: source.moves,
      onBook: input.ply < source.moves.length,
      ...(elo ? { targetElo: elo } : {}),
      ...(source.libraryGameId ? { libraryGameId: source.libraryGameId } : {}),
    }
  }
  return { ok: true, doc }
}

/** Rough half-move count from PGN movetext (for list display only). */
export function countPlies(pgn: string): number {
  const text = pgn
    .replace(/^\s*\[.*\]\s*$/gm, '')
    .replace(/\{[^}]*\}/g, '')
    .replace(/\([^)]*\)/g, '')
    .replace(/\d+\.(\.\.)?/g, ' ')
    .replace(/(1-0|0-1|1\/2-1\/2|\*)\s*$/, '')
  return text.split(/\s+/).filter((t) => /^[a-hKQRBNO]/.test(t)).length
}
