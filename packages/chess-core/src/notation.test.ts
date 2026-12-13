import { describe, expect, it } from 'vitest'
import { formatClk, fullmoveNumberOf, parseClk, parsePgn, sanToUci, toPgn, uciToSan, validateFen } from './notation.js'
import { STARTING_FEN } from './types.js'

describe('uci ↔ san', () => {
  it('converts both ways', () => {
    expect(uciToSan(STARTING_FEN, 'g1f3')).toBe('Nf3')
    expect(sanToUci(STARTING_FEN, 'Nf3')).toBe('g1f3')
    expect(sanToUci('8/4P3/8/8/8/8/k7/4K3 w - - 0 1', 'e8=N')).toBe('e7e8n')
    expect(uciToSan('r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1', 'e1g1')).toBe('O-O')
  })
  it('returns null for illegal moves', () => {
    expect(uciToSan(STARTING_FEN, 'e2e5')).toBeNull()
    expect(sanToUci(STARTING_FEN, 'Ke2')).toBeNull()
  })
})

describe('validateFen', () => {
  it('accepts a good FEN and rejects bad ones', () => {
    expect(validateFen(STARTING_FEN)).toEqual({ ok: true })
    expect(validateFen('8/8/8/8/8/8/8/8 w - - 0 1').ok).toBe(false)
    expect(validateFen('not a fen').ok).toBe(false)
  })
})

describe('clock comments', () => {
  it.each([
    [181_200, '0:03:01.2'],
    [3_723_450, '1:02:03.4'],
    [0, '0:00:00.0'],
    [-5, '0:00:00.0'],
  ])('formatClk(%i) = %s', (ms, text) => expect(formatClk(ms)).toBe(text))
  it.each([
    ['0:03:01.2', 181_200],
    ['0:03:01', 181_000],
    ['1:02:03.45', 3_723_450],
    ['03:01', 181_000],
    ['x', null],
  ])('parseClk(%s) = %s', (text, ms) => expect(parseClk(text)).toBe(ms))
})

describe('fullmoveNumberOf', () => {
  it('counts from the FEN, Black-first aware', () => {
    expect([0, 1, 2].map((p) => fullmoveNumberOf(STARTING_FEN, p))).toEqual([1, 1, 2])
    const bFirst = '4k3/8/8/8/8/8/8/R3K3 b - - 0 12'
    expect([0, 1, 2].map((p) => fullmoveNumberOf(bFirst, p))).toEqual([12, 13, 13])
  })
})

describe('PGN', () => {
  const moves = ['e2e4', 'e7e5', 'g1f3', 'b8c6']
  const clocks = [181_200, 180_800, 179_000, 178_500]

  it('exports headers, numbers and [%clk] comments', () => {
    const pgn = toPgn({
      headers: { Event: 'Live game', White: 'alice', Black: 'bob', TimeControl: '180+2' },
      moves,
      clocksMs: clocks,
      result: '1-0',
    })
    expect(pgn).toContain('[Event "Live game"]\n[Site "?"]')
    expect(pgn).toContain('[Result "1-0"]')
    expect(pgn).toContain('[TimeControl "180+2"]')
    expect(pgn).not.toContain('[FEN')
    expect(pgn.replace(/\s+/g, ' ')).toContain(
      '1. e4 { [%clk 0:03:01.2] } 1... e5 { [%clk 0:03:00.8] } 2. Nf3 { [%clk 0:02:59.0] }',
    )
    expect(pgn.split('\n').every((line) => line.length <= 80)).toBe(true)
    expect(pgn.trim().endsWith('1-0')).toBe(true)
  })
  it('round-trips moves, clocks and result', () => {
    const back = parsePgn(toPgn({ headers: {}, moves, clocksMs: clocks, result: '1/2-1/2' }))
    expect(back.moves).toEqual(moves)
    expect(back.sans).toEqual(['e4', 'e5', 'Nf3', 'Nc6'])
    expect(back.clocksMs).toEqual(clocks)
    expect(back.result).toBe('1/2-1/2')
  })
  it('round-trips a game from a custom FEN with Black to move', () => {
    const fen = '4k3/8/8/8/8/8/8/R3K3 b - - 0 12'
    const pgn = toPgn({ headers: {}, initialFen: fen, moves: ['e8d7', 'a1a7'], result: '*' })
    expect(pgn).toContain('[SetUp "1"]')
    expect(pgn).toContain(`[FEN "${fen}"]`)
    expect(pgn).toContain('12... Kd7 13. Ra7+')
    const back = parsePgn(pgn)
    expect(back.initialFen).toBe(fen)
    expect(back.moves).toEqual(['e8d7', 'a1a7'])
  })
  it('imports Lichess-style PGN with evals, NAGs, variations and comments', () => {
    const pgn = `[Event "Rated Blitz game"]
[White "a"]
[Black "b"]
[Result "0-1"]

1. e4 { [%eval 0.3] [%clk 0:03:00] } 1... e5 $1 { [%eval #-3] [%clk 0:02:59] } (1... c5 2. Nf3) 2. Nf3?! ; a remark
Nc6 0-1`
    const g = parsePgn(pgn)
    expect(g.moves).toEqual(['e2e4', 'e7e5', 'g1f3', 'b8c6'])
    expect(g.evals.slice(0, 3)).toEqual([{ cp: 30 }, { mate: -3 }, null])
    expect(g.clocksMs.slice(0, 2)).toEqual([180_000, 179_000])
    expect(g.result).toBe('0-1')
    expect(g.headers.White).toBe('a')
  })
  it('throws on an illegal move', () => {
    expect(() => parsePgn('1. e4 e4 *')).toThrow(/illegal or unknown move "e4"/)
  })
})
