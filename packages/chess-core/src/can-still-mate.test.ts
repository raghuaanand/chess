import { describe, expect, it } from 'vitest'
import {
  bishopsOnOppositeColours,
  canStillMate,
  hasInsufficientMatingMaterial,
  isInsufficientMaterial,
  parsePlacement,
} from './can-still-mate.js'
import type { Colour } from './types.js'

const sideToMove = (fen: string): Colour => (fen.split(' ')[1] === 'b' ? 'b' : 'w')
const opp = (c: Colour): Colour => (c === 'w' ? 'b' : 'w')

// Ported from lichess-org/scalachess test-kit/src/test/scala/InsufficientMatingMaterialTest.scala (MIT)
describe('bishopsOnOppositeColours (scalachess vectors)', () => {
  const trues = [
    '8/4b3/8/8/8/8/4B3/8 w - - 0 1',
    '8/4b3/8/8/2Q5/1K6/4B3/5B2 w - - 0 1',
    '5b2/1k2b1n1/3q4/8/2Q5/1K6/4B3/5B2 w - - 0 1',
    '6b1/1k3bn1/3q4/8/2Q5/1K6/4bB2/8 w - - 0 1',
    '6b1/1k3bn1/3B4/8/2Q2B2/1K6/4bB2/8 w - - 0 1',
    '2k2b2/5b2/8/8/8/3R4/1K2Q3/5B2 w - - 0 1',
    '2k2b2/6b1/7b/8/8/3R2B1/1K2Q3/5B2 w - - 0 1',
    '2k5/8/8/8/8/3R2B1/1K2Q3/5B2 w - - 0 1',
  ]
  const falses = [
    '4b3/8/8/8/8/8/4B3/8 w - - 0 1',
    '5b2/8/8/8/8/3R4/1K2QB2/8 w - - 0 1',
    '8/8/8/8/8/3R4/1K2B3/8 w - - 0 1',
    '5b2/8/8/8/8/3R4/1K2Q3/8 w - - 0 1',
  ]
  it.each(trues)('true: %s', (fen) => expect(bishopsOnOppositeColours(parsePlacement(fen))).toBe(true))
  it.each(falses)('false: %s', (fen) => expect(bishopsOnOppositeColours(parsePlacement(fen))).toBe(false))
})

describe('hasInsufficientMatingMaterial for the side NOT to move (scalachess vectors)', () => {
  const trues = [
    '8/6R1/K7/2NNN3/5NN1/4KN2/8/k7 w - - 0 1',
    '8/8/K7/8/1k6/8/8/8 w - - 0 1',
    '7k/8/8/8/3K4/8/8/8 w - - 0 1',
    '7k/5R2/5NQ1/8/3K4/8/8/8 w - - 0 1',
    'krq5/bqqq4/qqr5/1qq5/8/8/8/3qB2K b - - 0 1',
    '8/3k4/2q5/8/8/K1N5/8/8 b - - 0 1',
    '7k/8/6Q1/8/3K4/8/1n6/8 w - - 0 1',
  ]
  const falses = [
    'krq5/bqqq4/qqrp4/1qq5/8/8/8/3qB2K b - - 0 1',
    '8/7B/K7/2b5/1k6/8/8/8 b - - 0 1',
    '8/8/K7/2b5/1k6/5N2/8/8 b - - 0 1',
    '7k/5R2/5NQ1/8/3K4/8/1p6/8 w - - 0 1',
    '7k/5R2/5NQ1/8/3K4/8/2n5/8 w - - 0 1',
    '7k/5R2/5NQ1/8/3K4/1r6/8/8 w - - 0 1',
    '7k/8/8/5R2/3K4/8/1n6/8 w - - 0 1',
    '7k/8/6B1/8/3K4/8/1n6/8 w - - 0 1',
    '7k/5P2/8/8/3K4/8/1n6/8 w - - 0 1',
    '7k/6N1/8/8/3K4/8/1n6/8 w - - 0 1',
  ]
  it.each(trues)('true: %s', (fen) =>
    expect(hasInsufficientMatingMaterial(fen, opp(sideToMove(fen)))).toBe(true),
  )
  it.each(falses)('false: %s', (fen) =>
    expect(hasInsufficientMatingMaterial(fen, opp(sideToMove(fen)))).toBe(false),
  )
})

describe('canStillMate: timeout table (chess-domain skill, spec 03)', () => {
  it.each([
    ['lone king vs queen', '4k3/8/8/8/8/8/8/3QK3 w - - 0 1', 'b', false],
    ['K+N vs bare K', '4k3/8/8/8/8/8/8/3NK3 w - - 0 1', 'w', false],
    ['K+B vs bare K', '4k3/8/8/8/8/8/8/3BK3 w - - 0 1', 'w', false],
    ['K+N vs K+P: knight side CAN mate (spec 03 test 4)', '4k3/8/8/8/8/8/4P3/n3K3 w - - 0 1', 'b', true],
    ['K+N vs K+R can mate', '4k3/8/8/8/8/8/8/n3K2R w - - 0 1', 'b', true],
    ['K+N vs K+Q: Lichess says cannot (FIDE helpmate exists, see module note)', '4k3/8/8/8/8/8/8/n3K2Q w - - 0 1', 'b', false],
    ['K+2N vs K can (helpmate)', '4k3/8/8/8/8/8/8/1NN1K3 w - - 0 1', 'w', true],
    ['K+B vs K+N can', '4k3/8/8/8/8/8/8/n3KB2 w - - 0 1', 'w', true],
    ['K+B vs K+B same colour cannot', '2b1k3/8/8/8/8/8/8/4KB2 w - - 0 1', 'w', false],
    ['K+B vs K+B opposite colours can', '3bk3/8/8/8/8/8/8/4KB2 w - - 0 1', 'w', true],
    ['K+B vs K+R: Lichess says cannot (FIDE helpmate exists, see module note)', '4k2r/8/8/8/8/8/8/4KB2 w - - 0 1', 'w', false],
    ['K+P can', '4k3/8/8/8/8/8/4P3/4K3 w - - 0 1', 'w', true],
    ['K+R can', '4k3/8/8/8/8/8/8/R3K3 w - - 0 1', 'w', true],
  ] as const)('%s', (_name, fen, colour, expected) => {
    expect(canStillMate(fen, colour)).toBe(expected)
  })
})

describe('isInsufficientMaterial (neither side can mate)', () => {
  it.each([
    ['K v K', '4k3/8/8/8/8/8/8/4K3 w - - 0 1', true],
    ['K+B v K', '4k3/8/8/8/8/8/8/3BK3 w - - 0 1', true],
    ['K+N v K', '4k3/8/8/8/8/8/8/3NK3 w - - 0 1', true],
    ['K+B v K+B same colour', '2b1k3/8/8/8/8/8/8/4KB2 w - - 0 1', true],
    ['K+B v K+B opposite colour', '3bk3/8/8/8/8/8/8/4KB2 w - - 0 1', false],
    ['K+N v K+N', '3nk3/8/8/8/8/8/8/3NK3 w - - 0 1', false],
    ['K+P v K', '4k3/8/8/8/8/8/4P3/4K3 w - - 0 1', false],
  ] as const)('%s', (_n, fen, expected) => expect(isInsufficientMaterial(fen)).toBe(expected))
})
