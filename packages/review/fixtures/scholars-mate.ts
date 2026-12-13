import type { ReviewInput } from '../src/types.js'

/**
 * Hand-built analysis for 1.e4 e5 2.Bc4 Nc6 3.Qh5 Nf6?? 4.Qxf7#.
 * Scores are White POV; lines best-first for the side to move. Values are illustrative,
 * chosen so the expected classes are clear: plies 0–3 book, 3.Qh5 Excellent (not top move),
 * 3…Nf6 Blunder (allows mate), 4.Qxf7# Best.
 */
export const SCHOLARS_MATE: ReviewInput = {
  initialFen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
  moves: ['e2e4', 'e7e5', 'f1c4', 'b8c6', 'd1h5', 'g8f6', 'h5f7'],
  bookPlies: 4,
  result: '1-0',
  positions: [
    { lines: [{ uci: 'e2e4', pv: ['e2e4', 'e7e5'], cp: 30 }, { uci: 'd2d4', pv: ['d2d4'], cp: 25 }] },
    { lines: [{ uci: 'e7e5', pv: ['e7e5'], cp: 35 }, { uci: 'c7c5', pv: ['c7c5'], cp: 40 }] },
    { lines: [{ uci: 'g1f3', pv: ['g1f3'], cp: 40 }, { uci: 'f1c4', pv: ['f1c4'], cp: 30 }] },
    { lines: [{ uci: 'g8f6', pv: ['g8f6'], cp: 30 }, { uci: 'b8c6', pv: ['b8c6'], cp: 30 }] },
    { lines: [{ uci: 'g1f3', pv: ['g1f3'], cp: 30 }, { uci: 'd2d3', pv: ['d2d3'], cp: 25 }] },
    {
      lines: [
        { uci: 'g7g6', pv: ['g7g6', 'h5f3'], cp: 20 },
        { uci: 'd8e7', pv: ['d8e7'], cp: 30 },
      ],
    },
    { lines: [{ uci: 'h5f7', pv: ['h5f7'], mate: 1 }] },
    { lines: [], terminal: 'checkmate' },
  ],
}
