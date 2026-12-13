import { describe, expect, it } from 'vitest'
import { uuid } from './uuid'

const V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/
const real = (a: Uint8Array<ArrayBuffer>) => globalThis.crypto.getRandomValues(a)
const allOnes = (a: Uint8Array<ArrayBuffer>) => a.fill(0xff)

describe('uuid', () => {
  it('uses crypto.randomUUID when present', () => {
    expect(uuid({ randomUUID: () => 'x', getRandomValues: real })).toBe('x')
  })
  it('falls back to getRandomValues on plain http (no randomUUID)', () => {
    expect(uuid({ getRandomValues: allOnes })).toBe('ffffffff-ffff-4fff-bfff-ffffffffffff')
    expect(uuid({ getRandomValues: real })).toMatch(V4)
  })
})
