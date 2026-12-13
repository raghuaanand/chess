import { afterEach, describe, expect, it } from 'vitest'
import { defaultConfig, parseBool } from './config.js'

const saved = process.env['RATED_REQUIRES_VERIFIED_EMAIL']
afterEach(() => {
  if (saved === undefined) delete process.env['RATED_REQUIRES_VERIFIED_EMAIL']
  else process.env['RATED_REQUIRES_VERIFIED_EMAIL'] = saved
})

describe('RATED_REQUIRES_VERIFIED_EMAIL', () => {
  it('defaults to true', () => {
    delete process.env['RATED_REQUIRES_VERIFIED_EMAIL']
    expect(defaultConfig().ratedNeedsVerifiedEmail).toBe(true)
  })
  it('can be switched off for development', () => {
    process.env['RATED_REQUIRES_VERIFIED_EMAIL'] = 'false'
    expect(defaultConfig().ratedNeedsVerifiedEmail).toBe(false)
  })
  it('parses booleans with a fallback', () => {
    expect(parseBool('0', true)).toBe(false)
    expect(parseBool('YES', false)).toBe(true)
    expect(parseBool('maybe', true)).toBe(true)
  })
})
