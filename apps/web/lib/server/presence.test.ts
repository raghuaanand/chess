import { describe, expect, it, vi } from 'vitest'
vi.mock('server-only', () => ({}))
vi.mock('./redis', () => ({ redis: () => ({}) }))
const { parsePresence } = await import('./presence')

describe('parsePresence', () => {
  it('reads JSON and plain forms', () => {
    expect(parsePresence(null)).toEqual({ status: 'offline' })
    expect(parsePresence('{"status":"online"}')).toEqual({ status: 'online' })
    expect(parsePresence('{"status":"playing","gameId":"g1"}')).toEqual({ status: 'playing', gameId: 'g1' })
    expect(parsePresence('playing:g2')).toEqual({ status: 'playing', gameId: 'g2' })
    expect(parsePresence('online')).toEqual({ status: 'online' })
    expect(parsePresence('garbage')).toEqual({ status: 'offline' })
  })
})
