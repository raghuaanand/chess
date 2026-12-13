import { applyUci, inCheck, legalMoves, newGame, replay, type GameState as CoreState } from '@chess/chess-core'
import type { FactPayload, GameState } from '@chess/protocol'

/** Moves confirmed by the server, plus at most one optimistic move of ours. */
export type LiveView = {
  snapshot: GameState
  /** Confirmed moves (uci + san), from the server. */
  moves: { uci: string; san: string }[]
  /** Our move sent but not yet confirmed. */
  pending: { uci: string; moveId: string; san: string } | null
  premove: string | null
}

export type ClockSnap = { remainingMs: { w: number; b: number }; sideToMove: 'w' | 'b'; running: boolean; receivedAt: number }

export function fromSnapshot(s: GameState): LiveView {
  return { snapshot: s, moves: s.moves.map((m) => ({ uci: m.uci, san: m.san })), pending: null, premove: null }
}

/** chess-core state for the confirmed moves, optionally with the pending move on top. */
export function coreState(v: LiveView, withPending = true): CoreState {
  const ucis = v.moves.map((m) => m.uci)
  if (withPending && v.pending) ucis.push(v.pending.uci)
  return replay(v.snapshot.initialFen, ucis)
}

/** Clocks run once both sides made their first move (spec 03), while the game is started and live. */
export function clocksRunning(status: GameState['status'], ply: number, live: boolean): boolean {
  return live && status === 'started' && ply >= 2
}

/** Apply a `game:moved` fact. Facts for plies we already have are ignored; a gap means we must re-join. */
export function applyMoved(
  v: LiveView,
  f: FactPayload<'game:moved'>,
): { kind: 'ok'; view: LiveView } | { kind: 'stale' } | { kind: 'gap' } {
  if (f.ply < v.moves.length) return { kind: 'stale' }
  if (f.ply > v.moves.length) return { kind: 'gap' }
  const ours = v.pending && (v.pending.moveId === f.moveId || v.pending.uci === f.uci)
  const moves = [...v.moves, { uci: f.uci, san: f.san }]
  return {
    kind: 'ok',
    view: {
      snapshot: {
        ...v.snapshot,
        status: v.snapshot.status === 'created' && moves.length >= 1 ? 'started' : v.snapshot.status,
        fen: f.fen,
        ply: moves.length,
        remainingMs: f.remainingMs,
        sideToMove: f.sideToMove,
        serverNow: f.serverNow,
        ...(f.firstMoveDeadline !== undefined ? { firstMoveDeadline: f.firstMoveDeadline } : { firstMoveDeadline: undefined }),
        drawOfferBy: undefined,
      },
      moves,
      pending: ours ? null : v.pending,
      premove: v.premove,
    },
  }
}

/** Optimistically play our move. Returns null if it is illegal locally. */
export function withPending(v: LiveView, uci: string, moveId: string): LiveView | null {
  if (v.pending) return null
  const r = applyUci(coreState(v, false), uci)
  if (!r.ok) return null
  return { ...v, pending: { uci, moveId, san: r.move.san }, premove: null }
}

/**
 * Moves the user may enter now. On our turn: legal moves. On the opponent's turn: "premove" candidates,
 * i.e. moves that would be legal if it were our turn (checked again when the premove is played).
 */
export function movableNow(v: LiveView): { moves: string[]; premove: boolean } {
  const you = v.snapshot.you
  if (!you || v.snapshot.status === 'ended' || v.snapshot.status === 'aborted') return { moves: [], premove: false }
  const s = coreState(v)
  if (s.sideToMove === you) return v.pending ? { moves: [], premove: false } : { moves: legalMoves(s), premove: false }
  return { moves: premoveCandidates(s.fen, you), premove: true }
}

export function premoveCandidates(fen: string, you: 'w' | 'b'): string[] {
  const parts = fen.split(' ')
  parts[1] = you
  parts[3] = '-' // en passant belongs to the side that just moved
  try {
    return legalMoves(newGame(parts.join(' ')))
  } catch {
    return []
  }
}

export function checkSquareOf(s: CoreState): string | null {
  if (!inCheck(s)) return null
  const rows = s.fen.split(' ')[0]!.split('/')
  const king = s.sideToMove === 'w' ? 'K' : 'k'
  for (let r = 0; r < 8; r++) {
    let file = 0
    for (const ch of rows[r]!) {
      if (/\d/.test(ch)) file += Number(ch)
      else {
        if (ch === king) return `${'abcdefgh'[file]}${8 - r}`
        file++
      }
    }
  }
  return null
}

const VALUES: Record<string, number> = { p: 1, n: 3, b: 3, r: 5, q: 9 }
const START: Record<string, number> = { p: 8, n: 2, b: 2, r: 2, q: 1 }

/** Pieces each side has captured (from piece counts), and the material difference (White − Black). */
export function capturedMaterial(fen: string): { byWhite: string[]; byBlack: string[]; diff: number } {
  const placement = fen.split(' ')[0] ?? ''
  const count: Record<string, number> = {}
  for (const ch of placement) if (/[pnbrqPNBRQ]/.test(ch)) count[ch] = (count[ch] ?? 0) + 1
  const byWhite: string[] = []
  const byBlack: string[] = []
  let diff = 0
  for (const p of ['q', 'r', 'b', 'n', 'p']) {
    const blackLeft = count[p] ?? 0
    const whiteLeft = count[p.toUpperCase()] ?? 0
    // Promotions can push counts above the start; never show negative captures.
    for (let i = 0; i < Math.max(0, START[p]! - blackLeft); i++) byWhite.push(p)
    for (let i = 0; i < Math.max(0, START[p]! - whiteLeft); i++) byBlack.push(p.toUpperCase())
    diff += (whiteLeft - blackLeft) * VALUES[p]!
  }
  return { byWhite, byBlack, diff }
}

/** Parse a typed move ("e4", "Nf3", "e2e4", "O-O") into UCI, or null. */
export function typedMoveToUci(s: CoreState, text: string): string | null {
  const t = text.trim()
  if (!t) return null
  const legal = legalMoves(s)
  if (/^[a-h][1-8][a-h][1-8][qrbn]?$/i.test(t) && legal.includes(t.toLowerCase())) return t.toLowerCase()
  const norm = (x: string) => x.replace(/[+#!?]/g, '').replace(/0/g, 'O')
  for (const uci of legal) {
    const r = applyUci(s, uci)
    if (r.ok && norm(r.move.san) === norm(t)) return uci
  }
  return null
}

export const RESULT_TEXT: Record<string, string> = {
  checkmate: 'by checkmate',
  resign: 'by resignation',
  timeout: 'on time',
  timeout_vs_insufficient: 'timeout vs insufficient material',
  stalemate: 'by stalemate',
  insufficient: 'insufficient material',
  repetition: 'by repetition',
  fifty_moves: 'by the 50-move rule',
  agreement: 'by agreement',
  abandoned: 'by abandonment',
  aborted: 'game aborted',
}

export function resultHeadline(result: string | undefined, you: 'w' | 'b' | undefined): string {
  if (!result || result === '*') return 'Game over'
  if (result === '1/2-1/2') return 'Draw'
  const winner = result === '1-0' ? 'w' : 'b'
  if (!you) return winner === 'w' ? 'White won' : 'Black won'
  return winner === you ? 'You won' : 'You lost'
}
