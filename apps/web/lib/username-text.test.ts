import { describe, expect, it } from 'vitest'
import { Username } from '@chess/protocol'
import { usernameProblem } from './username-text'

describe('usernameProblem', () => {
  it.each(['ab', 'a'.repeat(21), '_abc', 'ab cd', 'admin', 'Support', 'name!'])('rejects %s like the protocol does', (u) => {
    expect(usernameProblem(u)).not.toBeNull()
    expect(Username.safeParse(u).success).toBe(false)
  })
  it.each(['abc', 'Magnus', 'a_b-c', '7seven', 'x'.repeat(20)])('accepts %s like the protocol does', (u) => {
    expect(usernameProblem(u)).toBeNull()
    expect(Username.safeParse(u).success).toBe(true)
  })
})
