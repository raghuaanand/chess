import { describe, expect, it } from 'vitest'
import { displayRemaining, formatClock } from './clock'
import { kingSquare, piecesFromFen, sideToMove } from './fen'
import { evalLabel } from './eval-bar'
import { CLASS_ORDER, CLASS_STYLE } from './classification'

describe('formatClock', () => {
  it.each([
    [0, '0.0'],
    [19_999, '19.9'],
    [20_000, '0:20'],
    [65_400, '1:05'],
    [600_000, '10:00'],
    [3_600_000, '1:00:00'],
    [3_725_000, '1:02:05'],
    [-50, '0.0'],
  ])('%i ms → %s', (ms, text) => expect(formatClock(ms)).toBe(text))
})

describe('displayRemaining', () => {
  const snap = { remainingMs: { w: 60_000, b: 30_000 }, sideToMove: 'w' as const, running: true, receivedAt: 1000 }
  it('counts down only the side to move', () => {
    expect(displayRemaining(snap, 3500)).toEqual({ w: 57_500, b: 30_000 })
  })
  it('never goes below zero and does not move when stopped', () => {
    expect(displayRemaining(snap, 1_000_000).w).toBe(0)
    expect(displayRemaining({ ...snap, running: false }, 9999)).toEqual({ w: 60_000, b: 30_000 })
  })
})

describe('fen helpers', () => {
  const start = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'
  it('reads pieces, side and kings', () => {
    const p = piecesFromFen(start)
    expect(p.size).toBe(32)
    expect(p.get('e1')).toBe('wK')
    expect(p.get('d8')).toBe('bQ')
    expect(p.get('e4')).toBeUndefined()
    expect(sideToMove(start)).toBe('w')
    expect(kingSquare(start, 'b')).toBe('e8')
  })
})


describe('evalLabel', () => {
  it('formats centipawns and mates from White’s view', () => {
    expect(evalLabel(123, null)).toBe('+1.2')
    expect(evalLabel(-50, undefined)).toBe('-0.5')
    expect(evalLabel(0, null)).toBe('0.0')
    expect(evalLabel(null, 3)).toBe('M3')
    expect(evalLabel(400, -2)).toBe('-M2')
    expect(evalLabel(null, null)).toBe('')
  })
})

describe('classification styles', () => {
  it('cover every review class with a token colour', () => {
    for (const c of CLASS_ORDER) expect(CLASS_STYLE[c]?.colour).toBe(`var(--class-${c})`)
  })
})
