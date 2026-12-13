import { DEFAULT_CLOCK_CONFIG, type ClockConfig } from '@chess/chess-core'

/** Everything tunable. Defaults follow specs 02–04 (values marked "verify" there are PARITY items). */
export interface RealtimeConfig {
  port: number
  webOrigin: string
  redisUrl: string
  liveTokenSecret: string
  /** Prefix for every Redis key, channel and queue this server uses (tests use their own). */
  keyPrefix: string
  /** Server clock. Injected so tests can move time. Integer ms. */
  now: () => number
  instanceId: string
  clock: ClockConfig
  presenceTtlMs: number
  liveChallengeTtlMs: number
  dailyChallengeTtlMs: number
  maxOpenChallenges: number
  /** No socket for this long during a started game = disconnected (spec 04). */
  disconnectGraceMs: number
  /** Opponent may claim the win this long after the disconnect (spec 04). */
  claimAfterMs: number
  rematchWindowMs: number
  maxDrawOffers: number
  /** Redis copy of a finished game is kept this long (rematch, late joins). */
  endedGameTtlMs: number
  ownerLockMs: number
  sweepIntervalMs: number
  liveEvalMovetimeMs: number
  liveEvalBudgetMs: number
  practiceMoveTimeoutMs: number
  /** Require a verified email for rated challenges (spec 02). */
  ratedNeedsVerifiedEmail: boolean
  /** Turn the background sweeper and precise timers on (tests drive them by hand). */
  autoTimers: boolean
}

/** 'false' / '0' / 'no' → false; 'true' / '1' / 'yes' → true; anything else → fallback. */
export function parseBool(v: string | undefined, fallback: boolean): boolean {
  if (v === undefined) return fallback
  const s = v.trim().toLowerCase()
  if (['false', '0', 'no', 'off'].includes(s)) return false
  if (['true', '1', 'yes', 'on'].includes(s)) return true
  return fallback
}

export function defaultConfig(overrides: Partial<RealtimeConfig> = {}): RealtimeConfig {
  return {
    port: Number(process.env['REALTIME_PORT'] ?? 4000),
    webOrigin: process.env['WEB_ORIGIN'] ?? 'http://localhost:3000',
    redisUrl: process.env['REDIS_URL'] ?? 'redis://localhost:6380',
    liveTokenSecret: process.env['LIVE_TOKEN_SECRET'] ?? '',
    keyPrefix: '',
    now: () => Date.now(),
    instanceId: `rt-${process.pid}-${Math.random().toString(36).slice(2, 8)}`,
    clock: DEFAULT_CLOCK_CONFIG,
    presenceTtlMs: 45_000,
    liveChallengeTtlMs: 60_000,
    dailyChallengeTtlMs: 7 * 24 * 3600_000,
    maxOpenChallenges: 5,
    disconnectGraceMs: 5_000,
    claimAfterMs: 60_000,
    rematchWindowMs: 60_000,
    maxDrawOffers: 3,
    endedGameTtlMs: 3600_000,
    ownerLockMs: 10_000,
    sweepIntervalMs: 1_000,
    liveEvalMovetimeMs: 150,
    liveEvalBudgetMs: 2_000,
    practiceMoveTimeoutMs: 10_000,
    // Dev has no email service: RATED_REQUIRES_VERIFIED_EMAIL=false lets unverified users play rated games.
    ratedNeedsVerifiedEmail: parseBool(process.env['RATED_REQUIRES_VERIFIED_EMAIL'], true),
    autoTimers: true,
    ...overrides,
  }
}
