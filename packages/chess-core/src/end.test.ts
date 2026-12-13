import { describe, expect, it } from 'vitest'
import {
  canAbort,
  endOnAbandon,
  endOnAbort,
  endOnAgreement,
  endOnResign,
  endOnTimeout,
  gameEnd,
  repetitionCount,
  tryMove,
} from './end.js'
import { newGame, replay } from './game.js'
import { STARTING_FEN } from './types.js'

const shuffle = ['g1f3', 'g8f6', 'f3g1', 'f6g8']

describe('gameEnd', () => {
  it('none at the start', () => expect(gameEnd(newGame())).toBeNull())
  it('checkmate (fool’s mate)', () => {
    expect(gameEnd(replay(STARTING_FEN, ['f2f3', 'e7e5', 'g2g4', 'd8h4']))).toEqual({
      result: '0-1',
      termination: 'checkmate',
      winner: 'b',
    })
  })
  it('stalemate', () => {
    expect(gameEnd(replay('7k/8/6K1/8/8/8/8/5Q2 w - - 0 1', ['f1f7']))).toEqual({
      result: '1/2-1/2',
      termination: 'stalemate',
      winner: null,
    })
  })
  it('insufficient material after the last capture', () => {
    expect(gameEnd(replay('4k3/8/8/8/8/8/8/3nK3 w - - 0 1', ['e1d1']))?.termination).toBe('insufficient')
  })
  it('threefold repetition is automatic', () => {
    const s = replay(STARTING_FEN, [...shuffle, ...shuffle])
    expect(repetitionCount(s)).toBe(3)
    expect(gameEnd(s)?.termination).toBe('repetition')
    expect(gameEnd(replay(STARTING_FEN, [...shuffle, ...shuffle.slice(0, 3)]))).toBeNull()
  })
  it('fivefold ends the game even when threefold is not automatic', () => {
    const rules = { autoThreefold: false, autoFiftyMoves: true }
    expect(gameEnd(replay(STARTING_FEN, [...shuffle, ...shuffle]), rules)).toBeNull()
    const five = replay(STARTING_FEN, [...shuffle, ...shuffle, ...shuffle, ...shuffle])
    expect(repetitionCount(five)).toBe(5)
    expect(gameEnd(five, rules)?.termination).toBe('repetition')
  })
  it('50-move rule at 100 plies', () => {
    const s = replay('4k3/8/8/8/8/8/8/R3K3 w - - 99 80', ['a1a2'])
    expect(gameEnd(s)).toEqual({ result: '1/2-1/2', termination: 'fifty_moves', winner: null })
  })
  it('75-move rule when 50-move is not automatic', () => {
    const rules = { autoThreefold: true, autoFiftyMoves: false }
    expect(gameEnd(replay('4k3/8/8/8/8/8/8/R3K3 w - - 99 80', ['a1a2']), rules)).toBeNull()
    expect(gameEnd(replay('4k3/8/8/8/8/8/8/R3K3 w - - 149 80', ['a1a2']), rules)?.termination).toBe(
      'fifty_moves',
    )
  })
  it('checkmate on the 100th ply beats the 50-move rule', () => {
    const s = replay('6k1/5ppp/8/8/8/8/8/R5K1 w - - 99 80', ['a1a8'])
    expect(gameEnd(s)?.termination).toBe('checkmate')
  })
})

describe('tryMove', () => {
  it('rejects the wrong player', () => {
    expect(tryMove(newGame(), 'e7e5', 'b')).toEqual({ ok: false, code: 'NOT_YOUR_TURN' })
  })
  it('rejects moves after the game ended', () => {
    const over = replay(STARTING_FEN, ['f2f3', 'e7e5', 'g2g4', 'd8h4'])
    expect(tryMove(over, 'a2a3', 'w')).toEqual({ ok: false, code: 'GAME_OVER' })
  })
  it('returns SAN and the end when the move finishes the game', () => {
    const r = tryMove(replay(STARTING_FEN, ['f2f3', 'e7e5', 'g2g4']), 'd8h4', 'b')
    expect(r.ok && r.san).toBe('Qh4#')
    expect(r.ok && r.end?.termination).toBe('checkmate')
  })
  it('passes through move errors', () => {
    expect(tryMove(newGame(), 'e2e5', 'w')).toEqual({ ok: false, code: 'ILLEGAL' })
  })
})

describe('non-board endings', () => {
  it('timeout: opponent can mate → loss', () => {
    expect(endOnTimeout('4k3/8/8/8/8/8/8/R3K3 b - - 0 1', 'b')).toEqual({
      result: '1-0',
      termination: 'timeout',
      winner: 'w',
    })
  })
  it('spec 03 test 3: White flags, Black has K+B only → draw', () => {
    expect(endOnTimeout('4kb2/8/8/8/8/8/8/4K3 w - - 0 1', 'w')).toEqual({
      result: '1/2-1/2',
      termination: 'timeout_vs_insufficient',
      winner: null,
    })
  })
  it('K+B vs K+P: the bishop side can mate (pawn can block), so a flag loses', () => {
    expect(endOnTimeout('4kb2/8/8/8/8/8/4P3/4K3 w - - 0 1', 'w').result).toBe('0-1')
  })
  it('spec 03 test 4: Black K+N, White K+P, White flags → Black wins', () => {
    expect(endOnTimeout('4k3/8/8/8/8/8/4P3/n3K3 w - - 0 1', 'w')).toEqual({
      result: '0-1',
      termination: 'timeout',
      winner: 'b',
    })
  })
  it('abandonment follows the same material rule', () => {
    expect(endOnAbandon('4k3/8/8/8/8/8/8/R3K3 b - - 0 1', 'b').result).toBe('1-0')
    expect(endOnAbandon('4k3/8/8/8/8/8/8/3QK3 w - - 0 1', 'w')).toEqual({
      result: '1/2-1/2',
      termination: 'abandoned',
      winner: null,
    })
  })
  it('resign, agreement, abort', () => {
    expect(endOnResign('w')).toEqual({ result: '0-1', termination: 'resign', winner: 'b' })
    expect(endOnAgreement()).toEqual({ result: '1/2-1/2', termination: 'agreement', winner: null })
    expect(endOnAbort()).toEqual({ result: null, termination: 'aborted', winner: null })
  })
  it('abort allowed until both sides have moved', () => {
    expect([0, 1, 2, 3].map(canAbort)).toEqual([true, true, false, false])
  })
})
