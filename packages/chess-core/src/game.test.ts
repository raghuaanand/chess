import { describe, expect, it } from 'vitest'
import { applyUci, legalMoves, newGame, positionKey, replay } from './game.js'
import { STARTING_FEN } from './types.js'

const play = (fen: string, uci: string) => applyUci(newGame(fen), uci)

describe('replay and applyUci', () => {
  it('replays a short game with ply, side, SAN and history', () => {
    const s = replay(STARTING_FEN, ['e2e4', 'e7e5', 'g1f3'])
    expect(s.ply).toBe(3)
    expect(s.sideToMove).toBe('b')
    expect(s.sans).toEqual(['e4', 'e5', 'Nf3'])
    expect(s.fen).toBe('rnbqkbnr/pppp1ppp/8/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R b KQkq - 1 2')
    expect(s.positionKeys).toHaveLength(4)
  })
  it('throws on an illegal stored move, naming the ply', () => {
    expect(() => replay(STARTING_FEN, ['e2e4', 'e2e4'])).toThrow(/move 1 \(e2e4\) rejected: ILLEGAL/)
  })
  it('rejects malformed UCI', () => {
    expect(play(STARTING_FEN, 'e2-e4')).toEqual({ ok: false, code: 'BAD_UCI' })
  })
  it('has 20 legal moves at the start', () => {
    expect(legalMoves(newGame())).toHaveLength(20)
  })
  it('positionKey drops the move counters', () => {
    expect(positionKey(STARTING_FEN)).toBe('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq -')
  })
})

describe('castling (chess-domain edge cases)', () => {
  it('C1: cannot castle through an attacked square', () => {
    expect(play('4kr2/8/8/8/8/8/8/4K2R w K - 0 1', 'e1g1')).toEqual({ ok: false, code: 'ILLEGAL' })
  })
  it('C2: cannot castle out of check', () => {
    expect(play('4k3/8/8/8/8/8/8/R3K2r w Q - 0 1', 'e1c1')).toEqual({ ok: false, code: 'ILLEGAL' })
  })
  it('C3: queenside castling is legal when only b1 is attacked', () => {
    const r = play('1r2k3/8/8/8/8/8/8/R3K3 w Q - 0 1', 'e1c1')
    expect(r.ok && r.move.san).toBe('O-O-O')
  })
  it('C4: capturing a rook on its home square removes that right', () => {
    const r = play('r3k2r/8/8/8/8/8/6B1/R3K2R w KQkq - 0 1', 'g2a8')
    expect(r.ok && r.state.fen.split(' ')[2]).toBe('KQk')
  })
  it('C5: a rook that moved never gets the right back', () => {
    const s = replay('r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1', ['h1h2', 'a8a7', 'h2h1'])
    expect(s.fen.split(' ')[2]).toBe('Qk')
  })
})

describe('en passant (chess-domain edge cases)', () => {
  it('E1: ep capture removes the pawn', () => {
    const r = play('4k3/8/8/3pP3/8/8/8/4K3 w - d6 0 2', 'e5d6')
    expect(r.ok && r.state.fen.split(' ')[0]).toBe('4k3/8/3P4/8/8/8/8/4K3')
  })
  it('E2: the chance passes after one move', () => {
    const s = replay('4k3/8/8/3pP3/8/8/8/4K3 w - d6 0 2', ['e1e2', 'e8e7'])
    expect(applyUci(s, 'e5d6')).toEqual({ ok: false, code: 'ILLEGAL' })
  })
  it('E3: ep that exposes the king on the rank is illegal', () => {
    expect(play('8/8/8/K2pP2r/8/8/8/4k3 w - d6 0 1', 'e5d6')).toEqual({ ok: false, code: 'ILLEGAL' })
  })
  it('E4: ep that removes the checking pawn is legal', () => {
    const r = play('4k3/8/8/3pP3/4K3/8/8/8 w - d6 0 1', 'e5d6')
    expect(r.ok).toBe(true)
  })
})

describe('promotion (chess-domain edge cases)', () => {
  const P1 = '8/4P3/8/8/8/8/k7/4K3 w - - 0 1'
  it.each(['q', 'r', 'b', 'n'])('P1: e7e8%s is legal', (p) => {
    expect(play(P1, `e7e8${p}`).ok).toBe(true)
  })
  it('P1: a promotion without a piece is rejected with PROMOTION_REQUIRED', () => {
    expect(play(P1, 'e7e8')).toEqual({ ok: false, code: 'PROMOTION_REQUIRED' })
  })
  it('a promotion letter on a non-promotion move is illegal', () => {
    expect(play(STARTING_FEN, 'e2e4q')).toEqual({ ok: false, code: 'ILLEGAL' })
  })
  it('P2: capture-promotion SAN', () => {
    const r = play('3r4/4P3/8/8/8/8/k7/4K3 w - - 0 1', 'e7d8q')
    expect(r.ok && r.move.san).toBe('exd8=Q')
  })
  it.each(['f7f8q', 'f7f8r'])('P3: %s mates', (uci) => {
    const r = play('7k/5P2/6K1/8/8/8/8/8 w - - 0 1', uci)
    expect(r.ok && r.move.san.endsWith('#')).toBe(true)
  })
  it('legalMoves lists each promotion piece', () => {
    expect(legalMoves(newGame(P1)).filter((m) => m.startsWith('e7e8')).sort()).toEqual([
      'e7e8b',
      'e7e8n',
      'e7e8q',
      'e7e8r',
    ])
  })
})
