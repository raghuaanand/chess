import { describe, expect, it } from 'vitest'
import { InfoCollector, parseBestMove, parseInfo, toWhitePov } from './uci.js'

describe('parseInfo', () => {
  it('parses a full multipv line with wdl', () => {
    const l = parseInfo(
      'info depth 18 seldepth 25 multipv 2 score cp -35 wdl 20 900 80 nodes 1234 nps 100 hashfull 3 tbhits 0 time 12 pv e7e5 g1f3 b8c6',
    )
    expect(l).toEqual({ depth: 18, multipv: 2, cp: -35, wdl: [20, 900, 80], nodes: 1234, pv: ['e7e5', 'g1f3', 'b8c6'] })
  })
  it('parses mate scores and bounds', () => {
    expect(parseInfo('info depth 5 score mate -2 pv h7h8')?.mate).toBe(-2)
    expect(parseInfo('info depth 9 score cp 40 lowerbound nodes 1 pv e2e4')?.bound).toBe('lowerbound')
  })
  it('defaults multipv to 1 and ignores non-score lines', () => {
    expect(parseInfo('info depth 3 score cp 10 pv d2d4')?.multipv).toBe(1)
    expect(parseInfo('info depth 10 currmove e2e4 currmovenumber 1')).toBeNull()
    expect(parseInfo('info string NNUE evaluation using nn.nnue')).toBeNull()
  })
})

describe('InfoCollector', () => {
  it('keeps the last exact line per multipv', () => {
    const c = new InfoCollector()
    c.push('info depth 10 multipv 1 score cp 20 pv e2e4')
    c.push('info depth 10 multipv 2 score cp 10 pv d2d4')
    c.push('info depth 11 multipv 1 score cp 99 lowerbound pv e2e4')
    c.push('info depth 11 multipv 1 score cp 25 pv e2e4 e7e5')
    expect(c.result().map((l) => [l.multipv, l.cp])).toEqual([
      [1, 25],
      [2, 10],
    ])
  })
})

describe('parseBestMove / toWhitePov', () => {
  it('parses bestmove with and without ponder', () => {
    expect(parseBestMove('bestmove e2e4 ponder e7e5')).toEqual({ best: 'e2e4', ponder: 'e7e5' })
    expect(parseBestMove('bestmove (none)')).toEqual({ best: null })
  })
  it('flips black-to-move scores', () => {
    expect(toWhitePov('b', { cp: 50, wdl: [600, 300, 100] })).toEqual({ cp: -50, wdl: [100, 300, 600] })
    expect(toWhitePov('b', { mate: 3 })).toEqual({ mate: -3 })
    expect(toWhitePov('w', { cp: 50 })).toEqual({ cp: 50 })
  })
})
