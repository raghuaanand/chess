import { describe, expect, it } from 'vitest'
import { STARTING_FEN, newGame } from '@chess/chess-core'
import type { GameState } from '@chess/protocol'
import {
  applyMoved,
  capturedMaterial,
  checkSquareOf,
  clocksRunning,
  coreState,
  fromSnapshot,
  movableNow,
  premoveCandidates,
  resultHeadline,
  typedMoveToUci,
  withPending,
} from './logic'

const player = (id: string) => ({ userId: id, username: id, rating: 800, provisional: true })
const snap = (over: Partial<GameState> = {}): GameState => ({
  gameId: 'g1',
  status: 'created',
  white: player('alice'),
  black: player('bob'),
  timeControl: { kind: 'live', baseMs: 180_000, incrementMs: 2_000 },
  category: 'blitz',
  rated: false,
  initialFen: STARTING_FEN,
  moves: [],
  fen: STARTING_FEN,
  ply: 0,
  remainingMs: { w: 180_000, b: 180_000 },
  sideToMove: 'w',
  serverNow: 1,
  evalVisible: false,
  you: 'w',
  ...over,
})

const moved = (ply: number, uci: string, san: string, fen: string, moveId?: string) => ({
  gameId: 'g1',
  ply,
  uci,
  san,
  fen,
  remainingMs: { w: 180_000, b: 180_000 },
  sideToMove: (ply % 2 === 0 ? 'b' : 'w') as 'w' | 'b',
  serverNow: 2,
  ...(moveId ? { moveId } : {}),
})

const AFTER_E4 = 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1'

describe('optimistic moves', () => {
  it('shows our move at once and clears it when the server confirms', () => {
    const v = withPending(fromSnapshot(snap()), 'e2e4', 'm1')!
    expect(v.pending?.san).toBe('e4')
    expect(coreState(v).ply).toBe(1)
    const r = applyMoved(v, moved(0, 'e2e4', 'e4', AFTER_E4, 'm1'))
    expect(r.kind).toBe('ok')
    if (r.kind === 'ok') {
      expect(r.view.pending).toBeNull()
      expect(r.view.moves).toEqual([{ uci: 'e2e4', san: 'e4' }])
      expect(r.view.snapshot.status).toBe('started')
    }
  })
  it('rejects illegal local moves and a second pending move', () => {
    expect(withPending(fromSnapshot(snap()), 'e2e5', 'm1')).toBeNull()
    const v = withPending(fromSnapshot(snap()), 'e2e4', 'm1')!
    expect(withPending(v, 'd2d4', 'm2')).toBeNull()
  })
  it('ignores stale facts and reports gaps', () => {
    const v = fromSnapshot(snap())
    expect(applyMoved(v, moved(1, 'e7e5', 'e5', STARTING_FEN)).kind).toBe('gap')
    const r = applyMoved(v, moved(0, 'e2e4', 'e4', AFTER_E4))
    if (r.kind !== 'ok') throw new Error('expected ok')
    expect(applyMoved(r.view, moved(0, 'e2e4', 'e4', AFTER_E4)).kind).toBe('stale')
  })
})

describe('movable moves and premoves', () => {
  it('gives legal moves on our turn and premove candidates on theirs', () => {
    const mine = movableNow(fromSnapshot(snap()))
    expect(mine.premove).toBe(false)
    expect(mine.moves).toHaveLength(20)
    const theirs = movableNow(fromSnapshot(snap({ you: 'b' })))
    expect(theirs.premove).toBe(true)
    expect(theirs.moves).toContain('e7e5')
  })
  it('spectators and finished games have no moves', () => {
    expect(movableNow(fromSnapshot(snap({ you: undefined }))).moves).toEqual([])
    expect(movableNow(fromSnapshot(snap({ status: 'ended' }))).moves).toEqual([])
  })
  it('premove candidates drop the opponent en-passant square', () => {
    expect(premoveCandidates(AFTER_E4.replace(' - 0 1', ' e3 0 1'), 'w').length).toBeGreaterThan(0)
  })
})

describe('helpers', () => {
  it('clocks run only after both first moves', () => {
    expect(clocksRunning('started', 1, true)).toBe(false)
    expect(clocksRunning('started', 2, true)).toBe(true)
    expect(clocksRunning('ended', 9, true)).toBe(false)
    expect(clocksRunning('started', 9, false)).toBe(false)
  })
  it('finds the checked king', () => {
    // Fool's mate final position: white king on e1 is mated.
    const s = newGame('rnb1kbnr/pppp1ppp/8/4p3/6Pq/5P2/PPPPP2P/RNBQKBNR w KQkq - 1 3')
    expect(checkSquareOf(s)).toBe('e1')
    expect(checkSquareOf(newGame())).toBeNull()
  })
  it('counts captured material', () => {
    const c = capturedMaterial('rnb1kbnr/pppp1ppp/8/8/8/8/PPPPPPPP/RNB1KBNR w KQkq - 0 1')
    expect(c.byWhite).toEqual(['q', 'p'])
    expect(c.byBlack).toEqual(['Q'])
    expect(c.diff).toBe(1)
  })
  it('parses typed moves', () => {
    const s = newGame()
    expect(typedMoveToUci(s, 'e4')).toBe('e2e4')
    expect(typedMoveToUci(s, 'Nf3')).toBe('g1f3')
    expect(typedMoveToUci(s, 'g1f3')).toBe('g1f3')
    expect(typedMoveToUci(s, 'Ke2')).toBeNull()
  })
  it('writes the headline from the viewer side', () => {
    expect(resultHeadline('1-0', 'w')).toBe('You won')
    expect(resultHeadline('1-0', 'b')).toBe('You lost')
    expect(resultHeadline('1/2-1/2', 'b')).toBe('Draw')
    expect(resultHeadline('0-1', undefined)).toBe('Black won')
  })
})
