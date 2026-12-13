import { describe, expect, it } from 'vitest'
import { pairOf, prefixPattern } from './friend-ids'

describe('friend ids', () => {
  it('orders pairs', () => {
    expect(pairOf('zed', 'amy')).toEqual({ userA: 'amy', userB: 'zed' })
    expect(pairOf('amy', 'zed')).toEqual({ userA: 'amy', userB: 'zed' })
  })
  it('escapes LIKE wildcards in search prefixes', () => {
    expect(prefixPattern('Ma_g%')).toBe('ma\\_g\\%%')
  })
})
