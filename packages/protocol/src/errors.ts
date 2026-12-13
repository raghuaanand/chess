import { z } from 'zod'

/**
 * Every error code an ack or REST response can carry. UI text for each lives in apps/web.
 * Grouped by spec; add new codes here before using them anywhere.
 */
export const ErrorCode = z.enum([
  // generic
  'INVALID_PAYLOAD',
  'UNAUTHORIZED',
  'TOKEN_EXPIRED',
  'NOT_ALLOWED',
  'NOT_FOUND',
  'RATE_LIMITED',
  'INTERNAL',
  // accounts (spec 01)
  'USERNAME_TAKEN',
  'USERNAME_INVALID',
  'ONBOARDING_ALREADY_DONE',
  // friends / challenges (spec 02)
  'RECIPIENT_OFFLINE',
  'CHALLENGE_UNAVAILABLE',
  'TOO_MANY_CHALLENGES',
  'CHALLENGE_EXPIRED',
  'ALREADY_IN_GAME',
  'EMAIL_NOT_VERIFIED',
  'INVALID_TIME_CONTROL',
  // live game (spec 04)
  'GAME_NOT_FOUND',
  'NOT_A_PLAYER',
  'ILLEGAL_MOVE',
  'PROMOTION_REQUIRED',
  'NOT_YOUR_TURN',
  'STALE_PLY',
  'GAME_OVER',
  'CANNOT_ABORT',
  'NO_DRAW_OFFER',
  'DRAW_OFFER_LIMIT',
  'CANNOT_CLAIM',
  'REMATCH_UNAVAILABLE',
  // win probability (spec 05)
  'EVAL_NOT_VISIBLE',
  // practice (spec 07)
  'INVALID_FEN',
  'INVALID_PGN',
  'PRACTICE_NOT_FOUND',
  'ENGINE_UNAVAILABLE',
  'ENGINE_TIMEOUT',
])
export type ErrorCode = z.infer<typeof ErrorCode>

export const ErrorBody = z.object({ ok: z.literal(false), code: ErrorCode, message: z.string().optional() })
export type ErrorBody = z.infer<typeof ErrorBody>

/** Result of every command ack and REST call. */
export type AckResult<T extends object = Record<never, never>> = ({ ok: true } & T) | ErrorBody

export const fail = (code: ErrorCode, message?: string): ErrorBody =>
  message === undefined ? { ok: false, code } : { ok: false, code, message }
