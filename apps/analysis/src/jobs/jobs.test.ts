import { describe, expect, it } from 'vitest'
import { countBookPlies, epd } from './book.js'
import { ENGINE_ELO_MAX, LEVELS, rng, settingsForElo } from './practice-levels.js'

describe('book', () => {
  it('strips move counters from FEN', () => {
    expect(epd('rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1')).toBe(
      'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq -',
    )
  })
  it('counts leading book plies and stops at the first miss', () => {
    const fens = ['a w - - 0 1', 'b b - - 0 1', 'c w - - 0 2', 'd b - - 0 2']
    const known = new Set(['a w - -', 'b b - -', 'd b - -'])
    expect(countBookPlies(fens, (e) => known.has(e))).toBe(2)
    expect(countBookPlies(fens, () => true, 3)).toBe(3)
  })
})

describe('practice levels', () => {
  it('has the ten spec 07 levels', () => {
    expect(Object.keys(LEVELS)).toHaveLength(10)
    expect(LEVELS[1]!.randomMoveChance).toBe(0.15)
    expect(LEVELS[5]!.elo).toBe(1600)
    expect(LEVELS[10]!.elo).toBeUndefined()
  })
  it('maps historical Elo to engine settings', () => {
    expect(settingsForElo(2105).elo).toBe(2105)
    expect(settingsForElo(3500).elo).toBe(ENGINE_ELO_MAX)
    expect(settingsForElo(1000)).toBe(LEVELS[3])
    expect(settingsForElo(500)).toBe(LEVELS[1])
  })
  it('seeded rng is reproducible', () => {
    const a = rng(42)
    const b = rng(42)
    expect([a(), a(), a()]).toEqual([b(), b(), b()])
  })
})
