import { describe, expect, it } from 'vitest'
import { STARTING_FEN } from '@chess/chess-core'
import { buildPracticeRecord, countPlies, sourceFromFen, sourceFromPgn } from './record'

const PGN = `[Event "Test"]
[WhiteElo "1850"]
[BlackElo "1720"]

1. e4 e5 2. Nf3 Nc6 3. Bb5 a6 1-0`

const base = { id: 'p1', userId: 'u1', level: 5, now: 1000, seed: 7 }

describe('practice record', () => {
  it('keeps the first plies as history and the real game for replay', () => {
    const src = sourceFromPgn(PGN)!
    const r = buildPracticeRecord({ ...base, source: src, ply: 2, colour: 'w', mode: 'replay' })
    expect(r.ok).toBe(true)
    if (!r.ok) return
    expect(r.doc.moves).toEqual(['e2e4', 'e7e5'])
    expect(r.doc.sans).toEqual(['e4', 'e5'])
    expect(r.doc.initialFen).toBe(STARTING_FEN)
    expect(r.doc.replay).toEqual({ realMoves: ['e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1b5', 'a7a6'], onBook: true, targetElo: 1720 })
  })
  it('free mode has no replay info', () => {
    const r = buildPracticeRecord({ ...base, source: sourceFromPgn(PGN)!, ply: 6, colour: 'b', mode: 'free' })
    expect(r.ok && r.doc.replay).toBe(undefined)
  })
  it('refuses plies past the end and finished positions', () => {
    expect(buildPracticeRecord({ ...base, source: sourceFromPgn(PGN)!, ply: 7, colour: 'w', mode: 'free' }).ok).toBe(false)
    const mated = sourceFromFen('rnb1kbnr/pppp1ppp/8/4p3/6Pq/5P2/PPPPP2P/RNBQKBNR w KQkq - 1 3')!
    expect(buildPracticeRecord({ ...base, source: mated, ply: 0, colour: 'w', mode: 'free' }).ok).toBe(false)
  })
  it('rejects bad input', () => {
    expect(sourceFromFen('not a fen')).toBeNull()
    expect(sourceFromPgn('1. e4 Ke7?? 2. Qxx')).toBeNull()
  })
})

describe('countPlies', () => {
  it('counts half-moves, ignoring headers, comments, numbers and the result', () => {
    expect(countPlies(PGN)).toBe(6)
    expect(countPlies('1. e4 { [%clk 0:03:00] } e5 2. O-O 1/2-1/2')).toBe(3)
  })
})
