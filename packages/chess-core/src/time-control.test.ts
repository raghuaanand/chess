import { describe, expect, it } from 'vitest'
import {
  categoryOf,
  estimatedMs,
  formatTimeControl,
  isAllowedTimeControl,
  parseTimeControl,
  pgnTimeControl,
  timeControlId,
  type TimeControl,
} from './time-control.js'
import { PRESETS } from './time-control/presets.js'

const tc = (text: string): TimeControl => {
  const r = parseTimeControl(text)
  if (!r) throw new Error(text)
  return r
}

describe('categoryOf (spec 03 test 1 and skill table)', () => {
  it.each([
    ['1+0', 'bullet'],
    ['2+1', 'bullet'],
    ['30s+0', 'bullet'],
    ['20s+1', 'bullet'],
    ['3+0', 'blitz'],
    ['3+2', 'blitz'],
    ['5+5', 'blitz'],
    ['10+0', 'rapid'],
    ['15+10', 'rapid'],
    ['3d', 'daily'],
  ])('%s → %s', (text, cat) => expect(categoryOf(tc(text))).toBe(cat))
  it('estimates base + 40 × increment', () => {
    expect(estimatedMs({ kind: 'live', baseMs: 120_000, incrementMs: 1_000 })).toBe(160_000)
    expect(estimatedMs({ kind: 'live', baseMs: 180_000, incrementMs: 2_000 })).toBe(260_000)
  })
})

describe('parse / format', () => {
  it.each([
    ['3+2', { kind: 'live', baseMs: 180_000, incrementMs: 2_000 }],
    ['3|2', { kind: 'live', baseMs: 180_000, incrementMs: 2_000 }],
    ['30s+0', { kind: 'live', baseMs: 30_000, incrementMs: 0 }],
    ['0.5+0', { kind: 'live', baseMs: 30_000, incrementMs: 0 }],
    ['3 days', { kind: 'daily', daysPerMove: 3 }],
    ['daily-14', { kind: 'daily', daysPerMove: 14 }],
  ])('parse %s', (text, expected) => expect(parseTimeControl(text)).toEqual(expected))
  it.each(['', 'abc', '3', '3+', '+2'])('rejects %j', (text) => expect(parseTimeControl(text)).toBeNull())
  it('formats', () => {
    expect(formatTimeControl(tc('3+2'))).toBe('3|2')
    expect(formatTimeControl(tc('30s+0'))).toBe('30s|0')
    expect(formatTimeControl(tc('1d'))).toBe('1 day')
    expect(formatTimeControl(tc('7d'))).toBe('7 days')
  })
  it('ids round-trip through parse for every preset', () => {
    for (const p of PRESETS) {
      expect(timeControlId(p.tc)).toBe(p.id)
      expect(parseTimeControl(p.id)).toEqual(p.tc)
    }
  })
  it('PGN TimeControl tag', () => {
    expect(pgnTimeControl(tc('3+2'))).toBe('180+2')
    expect(pgnTimeControl(tc('3d'))).toBe('1/259200')
  })
})

describe('isAllowedTimeControl (custom limits)', () => {
  it('every preset is allowed', () => PRESETS.forEach((p) => expect(isAllowedTimeControl(p.tc)).toBe(true)))
  it.each([
    ['7+3', true],
    ['180+60', true],
    ['181+0', false],
    ['10+61', false],
    ['45s+0', false],
    ['15d', false],
    ['4d', true],
  ])('%s → %s', (text, ok) => expect(isAllowedTimeControl(tc(text))).toBe(ok))
  it('rejects fractional increments', () => {
    expect(isAllowedTimeControl({ kind: 'live', baseMs: 180_000, incrementMs: 1_500 })).toBe(false)
  })
})
