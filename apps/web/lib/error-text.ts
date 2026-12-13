import type { ErrorCode } from '@chess/protocol'

/** Plain-language messages for error codes (packages/protocol keeps the codes; text lives here). */
const TEXT: Partial<Record<ErrorCode, string>> = {
  UNAUTHORIZED: 'Please log in again.',
  RATE_LIMITED: 'Too many attempts. Please wait a moment.',
  USERNAME_TAKEN: 'That username is taken.',
  USERNAME_INVALID: 'That username is not allowed.',
  RECIPIENT_OFFLINE: 'That player is offline.',
  CHALLENGE_UNAVAILABLE: "You can't challenge this player right now.",
  TOO_MANY_CHALLENGES: 'You have too many open challenges. Wait for an answer first.',
  CHALLENGE_EXPIRED: 'That challenge has expired.',
  ALREADY_IN_GAME: 'One of you is already in a game.',
  EMAIL_NOT_VERIFIED: 'Verify your email to play rated games. Casual games are fine.',
  INVALID_TIME_CONTROL: 'That time control is not allowed.',
  NOT_FOUND: 'Not found.',
  INTERNAL: 'Something went wrong. Please try again.',
}

export function errorText(code: string, fallback?: string): string {
  return TEXT[code as ErrorCode] ?? fallback ?? 'Something went wrong. Please try again.'
}

export const DECLINE_TEXT: Record<string, string> = {
  generic: 'declined your challenge.',
  later: 'is busy. Try again later.',
  timeControl: 'would prefer a different time control.',
  rated: 'would prefer a different rated setting.',
}
