import { STARTING_FEN } from '@chess/chess-core'
import { describe, expect, it } from 'vitest'
import { applyPracticeMove } from './handlers.js'
import type { PracticeRecord } from './store.js'

const rec = (over: Partial<PracticeRecord> = {}): PracticeRecord => ({
  id: 'p1',
  userId: 'u',
  initialFen: STARTING_FEN,
  moves: [],
  sans: [],
  userColour: 'w',
  level: 5,
  mode: 'free',
  status: 'active',
  createdAt: 0,
  seed: 1,
  ...over,
})

describe('applyPracticeMove', () => {
  it('lets the user move only on their turn and the computer only on its turn', () => {
    expect(applyPracticeMove(rec(), 0, 'e2e4', true)).toEqual({ ok: false, code: 'NOT_YOUR_TURN' })
    const a = applyPracticeMove(rec(), 0, 'e2e4', false)
    expect(a.ok && a.san).toBe('e4')
    if (!a.ok) return
    expect(applyPracticeMove(a.p, 1, 'e7e5', false)).toEqual({ ok: false, code: 'NOT_YOUR_TURN' })
    expect(applyPracticeMove(a.p, 1, 'e7e5', true).ok).toBe(true)
    expect(applyPracticeMove(a.p, 0, 'e7e5', true)).toEqual({ ok: false, code: 'STALE_PLY' })
  })

  it('records the deviation from the real game in replay mode', () => {
    const p = rec({ mode: 'replay', replay: { realMoves: ['e2e4', 'e7e5'], onBook: true } })
    const same = applyPracticeMove(p, 0, 'e2e4', false)
    expect(same.ok && same.p.replay?.onBook).toBe(true)
    const off = applyPracticeMove(p, 0, 'd2d4', false)
    expect(off.ok && off.p.replay).toEqual({ realMoves: ['e2e4', 'e7e5'], onBook: false, deviation: { ply: 0, realSan: 'e4' } })
  })

  it('ends the session on mate', () => {
    const p = rec({ moves: ['f2f3', 'e7e5', 'g2g4'], sans: ['f3', 'e5', 'g4'], userColour: 'b' })
    const a = applyPracticeMove(p, 3, 'd8h4', false)
    expect(a.ok && a.p.status).toBe('ended')
    expect(a.ok && a.p.result).toBe('0-1')
  })
})
