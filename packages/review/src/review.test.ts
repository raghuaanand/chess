import { describe, expect, it } from 'vitest'
import { SCHOLARS_MATE } from '../fixtures/scholars-mate.js'
import { keyMoments } from './key-moments.js'
import { sacrificePoints } from './material.js'
import { judgeRetry } from './retry.js'
import { buildReview, ReviewInputError, sanLine } from './review.js'

describe('buildReview — scholar’s mate fixture', () => {
  const r = buildReview(SCHOLARS_MATE)

  it('classifies every move', () => {
    expect(r.moves.map((m) => [m.san, m.classification])).toEqual([
      ['e4', 'book'],
      ['e5', 'book'],
      ['Bc4', 'book'],
      ['Nc6', 'book'],
      ['Qh5', 'excellent'],
      ['Nf6', 'blunder'],
      ['Qxf7#', 'best'],
    ])
  })

  it('computes EP loss and per-move accuracy (reference values from Python)', () => {
    expect(r.moves[4]!.epLoss).toBeCloseTo(0.009185469480310515, 9)
    expect(r.moves[5]!.epLoss).toBeCloseTo(0.4570453519292387, 9)
    expect(r.moves[4]!.accuracy).toBeCloseTo(96.95491955547786, 9)
    expect(r.moves[5]!.accuracy).toBeCloseTo(11.933175133477551, 9)
  })

  it('computes game accuracy like Lichess', () => {
    expect(r.tooShort).toBe(false)
    expect(r.accuracy.w).toBeCloseTo(98.46773263689154, 9)
    expect(r.accuracy.b).toBeCloseTo(23.770107851531655, 9)
  })

  it('counts classes per side', () => {
    expect(r.counts.w.book).toBe(2)
    expect(r.counts.w.excellent).toBe(1)
    expect(r.counts.w.best).toBe(1)
    expect(r.counts.b.blunder).toBe(1)
    expect(r.counts.b.book).toBe(2)
  })

  it('gives the best move in SAN with its line', () => {
    expect(r.moves[5]!.best).toEqual({ uci: 'g7g6', san: 'g6', line: ['g6', 'Qf3'] })
  })

  it('marks the blunder as a key moment and keeps the graph', () => {
    expect(r.keyMoments).toEqual([expect.objectContaining({ ply: 5, label: 'blunder' })])
    expect(r.graph).toHaveLength(8)
    expect(r.graph[7]).toBeCloseTo(0.97544744, 6)
  })

  it('stores the thresholds version', () => {
    expect(r.thresholdsVersion).toBe(1)
  })
})

describe('buildReview — edge cases', () => {
  it('no Book for games from a custom FEN', () => {
    const r = buildReview({ ...SCHOLARS_MATE, startedFromCustomFen: true })
    expect(r.moves.some((m) => m.classification === 'book')).toBe(false)
  })
  it('hides accuracy for games under 6 plies', () => {
    const r = buildReview({
      ...SCHOLARS_MATE,
      moves: SCHOLARS_MATE.moves.slice(0, 3),
      positions: SCHOLARS_MATE.positions.slice(0, 4),
    })
    expect(r.tooShort).toBe(true)
    expect(r.accuracy).toEqual({ w: null, b: null })
  })
  it('forced moves are Forced and excluded from accuracy', () => {
    const r = buildReview({
      initialFen: '7k/5Q2/8/8/8/8/8/K7 w - - 0 1',
      moves: ['f7f8'], // Qf8+ : Black's only legal reply is Kh7
      positions: [{ lines: [{ uci: 'f7f8', pv: ['f7f8'], cp: 1000 }] }, { lines: [{ uci: 'h8h7', pv: ['h8h7'], cp: 1000 }] }],
    })
    expect(r.moves[0]!.classification).toBe('best')
    const forced = buildReview({
      initialFen: '5Q1k/8/8/8/8/8/8/K7 b - - 0 1',
      moves: ['h8h7'],
      positions: [{ lines: [{ uci: 'h8h7', pv: ['h8h7'], cp: 1000 }] }, { lines: [{ uci: 'f8f5', pv: ['f8f5'], cp: 1000 }] }],
    })
    expect(forced.moves[0]!.classification).toBe('forced')
    expect(forced.moves[0]!.accuracy).toBeNull()
  })
  it('missing engine data gives a null class instead of guessing', () => {
    const positions = SCHOLARS_MATE.positions.slice()
    positions[5] = { lines: [] }
    const r = buildReview({ ...SCHOLARS_MATE, positions })
    expect(r.moves[4]!.classification).toBeNull()
    expect(r.moves[5]!.classification).toBeNull()
  })
  it('rejects mismatched input', () => {
    expect(() => buildReview({ ...SCHOLARS_MATE, positions: [] })).toThrow(ReviewInputError)
    expect(() => buildReview({ ...SCHOLARS_MATE, moves: ['e2e5', ...SCHOLARS_MATE.moves.slice(1)] })).toThrow(/illegal move/)
  })
})

describe('sacrificePoints', () => {
  it('a knight left to a pawn is a 3-point sacrifice', () => {
    expect(sacrificePoints('4k3/8/3p4/8/2N5/8/8/4K3 w - - 0 1', 'c4e5', ['d6e5'], 6)).toBe(3)
  })
  it('an even trade is not a sacrifice', () => {
    expect(sacrificePoints('4k3/8/3p4/4n3/2N5/8/8/4K3 w - - 0 1', 'c4e5', ['d6e5'], 6)).toBe(0)
  })
  it('pawn sacrifices do not count', () => {
    expect(sacrificePoints('4k3/8/3p4/8/4P3/8/8/4K3 w - - 0 1', 'e4e5', ['d6e5'], 6)).toBe(0)
  })
  it('counts the recapture just past the horizon', () => {
    // White Nxe5 (knight takes knight), Black d6xe5 recaptures within a horizon of 1 → even trade.
    expect(sacrificePoints('4k3/8/3p4/4n3/2N5/8/8/4K3 w - - 0 1', 'c4e5', ['d6e5'], 1)).toBe(0)
    // Horizon 0: the opponent's recapture isn't played at all → not a sacrifice either (no piece lost).
    expect(sacrificePoints('4k3/8/3p4/4n3/2N5/8/8/4K3 w - - 0 1', 'c4e5', ['d6e5'], 0)).toBe(0)
  })
  it('returns 0 on unplayable input', () => {
    expect(sacrificePoints('4k3/8/3p4/8/2N5/8/8/4K3 w - - 0 1', 'c4e5', ['a1a8'], 6)).toBe(0)
  })
})

describe('judgeRetry (no engine call)', () => {
  const lines = SCHOLARS_MATE.positions[5]!.lines // Black to move: g6 cp 20, Qe7 cp 30
  it('best move is correct', () => {
    expect(judgeRetry(lines, 'b', 'g7g6')).toBe('correct')
  })
  it('a nearly-as-good stored line is correct, unknown moves are unknown', () => {
    expect(judgeRetry(lines, 'b', 'd8e7')).toBe('correct') // loss ≈ 0.009
    expect(judgeRetry(lines, 'b', 'a7a6')).toBe('unknown')
  })
  it('a clearly worse stored line is try-again; a slightly worse one is good', () => {
    const l = [
      { uci: 'a', pv: ['a'], cp: 0 },
      { uci: 'b', pv: ['b'], cp: 30 },
      { uci: 'c', pv: ['c'], cp: 300 },
    ]
    expect(judgeRetry(l, 'b', 'b')).toBe('good')
    expect(judgeRetry(l, 'b', 'c')).toBe('try-again')
    expect(judgeRetry([], 'w', 'a')).toBe('unknown')
  })
})

describe('keyMoments', () => {
  const info = (classification: 'blunder' | 'best' | 'miss' | 'brilliant' = 'best') => ({
    colour: 'w' as const,
    classification,
    epBefore: 0.5,
    epAfter: 0.5,
  })
  it('picks swings ≥ 0.15, at least 4 plies apart, sorted by ply', () => {
    const ep = [0.5, 0.5, 0.9, 0.85, 0.3, 0.3, 0.3, 0.3, 0.6, 0.6]
    const moves = Array.from({ length: 9 }, () => info())
    moves[3] = info('blunder')
    const km = keyMoments(ep, moves)
    // swings: ply1 +0.4, ply3 −0.55, ply7 +0.3 ; ply1 and ply3 are < 4 apart → keep the bigger (3)
    expect(km.map((k) => k.ply)).toEqual([3, 7])
    expect(km[0]!.label).toBe('blunder')
  })
  it('adds the move that decided the game', () => {
    const ep = [0.5, 0.45, 0.48, 0.55, 0.6, 0.62]
    const km = keyMoments(ep, Array.from({ length: 5 }, () => info()), '1-0')
    expect(km).toEqual([expect.objectContaining({ ply: 2, decisive: true, label: 'turning-point' })])
  })
  it('labels a Miss as a missed win', () => {
    const ep = [0.5, 0.9, 0.9, 0.9, 0.9, 0.7]
    const moves = [info(), info(), info(), info(), info('miss')]
    const km = keyMoments(ep, moves)
    expect(km.find((k) => k.ply === 0)?.label).toBe('turning-point')
    expect(km.find((k) => k.ply === 4)?.label).toBe('missed-win')
  })
})

describe('sanLine', () => {
  it('stops at the first unplayable move', () => {
    expect(sanLine('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1', ['e2e4', 'e7e5', 'e4e5'])).toEqual([
      'e4',
      'e5',
    ])
  })
})
