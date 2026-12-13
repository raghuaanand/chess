import { RESERVED_USERNAMES } from '@chess/protocol'

/** Plain-language reason a username breaks the spec 01 rules, or null if it's fine. */
export function usernameProblem(u: string): string | null {
  if (u.length < 3) return 'Use at least 3 characters'
  if (u.length > 20) return 'Use at most 20 characters'
  if (!/^[A-Za-z0-9]/.test(u)) return 'Start with a letter or a digit'
  if (!/^[A-Za-z0-9_-]+$/.test(u)) return 'Use only letters, digits, _ and -'
  if ((RESERVED_USERNAMES as readonly string[]).includes(u.toLowerCase())) return 'That username is reserved'
  return null
}
