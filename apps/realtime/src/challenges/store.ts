import type { TimeControl } from '@chess/chess-core'
import type { ChallengeStatus, ChallengeView, PlayerInfo } from '@chess/protocol'
import { casGet, casUpdate } from '../cas.js'
import type { Ctx } from '../ctx.js'
import { rooms } from '../keys.js'

export interface ChallengeRecord {
  id: string
  from: PlayerInfo
  toUserId: string
  timeControl: TimeControl
  colour: 'w' | 'b' | 'random'
  rated: boolean
  /** Casual game with live win % for both players (spec 05; accepting = consent). */
  evalOptIn?: boolean
  status: ChallengeStatus
  createdAt: number
  expiresAt: number
  gameId?: string
  reason?: 'generic' | 'later' | 'timeControl' | 'rated'
}

export const toView = (c: ChallengeRecord): ChallengeView => ({
  challengeId: c.id,
  from: c.from,
  toUserId: c.toUserId,
  timeControl: c.timeControl,
  colour: c.colour,
  rated: c.rated,
  evalOptIn: c.evalOptIn === true,
  status: c.status,
  createdAt: c.createdAt,
  expiresAt: c.expiresAt,
})

export async function getChallenge(ctx: Ctx, id: string): Promise<ChallengeRecord | null> {
  return (await casGet<ChallengeRecord>(ctx.redis, ctx.keys.challenge(id)))?.doc ?? null
}

const KEEP_AFTER_FINAL_MS = 60_000

/**
 * Move a pending challenge to a final state exactly once. Returns the updated record if this call did it.
 * Final states are also written to Postgres (history) and announced to both sides.
 */
export async function finishChallenge(
  ctx: Ctx,
  id: string,
  status: Exclude<ChallengeStatus, 'pending'>,
  extra: { gameId?: string; reason?: ChallengeRecord['reason'] } = {},
  guard: (c: ChallengeRecord) => boolean = () => true,
): Promise<ChallengeRecord | null> {
  const done = await casUpdate<ChallengeRecord, ChallengeRecord | null>(ctx.redis, ctx.keys.challenge(id), (c) => {
    if (!c || c.status !== 'pending' || !guard(c)) return { skip: true, result: null }
    const next: ChallengeRecord = { ...c, status, ...extra }
    return { write: next, result: next, ttlMs: KEEP_AFTER_FINAL_MS }
  })
  if (!done) return null
  await ctx.redis
    .multi()
    .srem(ctx.keys.challengesOut(done.from.userId), id)
    .srem(ctx.keys.challengesIn(done.toUserId), id)
    .zrem(ctx.keys.challengeExpiries, id)
    .exec()
  ctx.io.to([rooms.user(done.from.userId), rooms.user(done.toUserId)]).emit('challenge:updated', {
    challengeId: id,
    status,
    ...(extra.reason ? { reason: extra.reason } : {}),
    ...(extra.gameId ? { gameId: extra.gameId } : {}),
  })
  await saveHistory(ctx, done).catch((err: unknown) => ctx.log('warn', `challenge history ${id}`, err))
  return done
}

async function saveHistory(ctx: Ctx, c: ChallengeRecord) {
  const tc = c.timeControl
  const data = {
    fromId: c.from.userId,
    toId: c.toUserId,
    baseMs: tc.kind === 'live' ? tc.baseMs : null,
    incrementMs: tc.kind === 'live' ? tc.incrementMs : null,
    daysPerMove: tc.kind === 'daily' ? tc.daysPerMove : null,
    colour: c.colour === 'w' ? ('white' as const) : c.colour === 'b' ? ('black' as const) : ('random' as const),
    rated: c.rated,
    status: c.status,
    gameId: c.gameId ?? null,
    createdAt: new Date(c.createdAt),
    expiresAt: new Date(c.expiresAt),
  }
  await ctx.db.challenge.upsert({ where: { id: c.id }, create: { id: c.id, ...data }, update: data })
}

/** Pending challenges in a user's set (pruning ids that are gone or final). */
export async function pendingIn(ctx: Ctx, setKey: string): Promise<ChallengeRecord[]> {
  const out: ChallengeRecord[] = []
  for (const id of await ctx.redis.smembers(setKey)) {
    const c = await getChallenge(ctx, id)
    if (c?.status === 'pending') out.push(c)
    else await ctx.redis.srem(setKey, id)
  }
  return out
}

/** Expire challenges whose time is up (sweeper). */
export async function expireDue(ctx: Ctx): Promise<void> {
  const now = ctx.cfg.now()
  for (const id of await ctx.redis.zrangebyscore(ctx.keys.challengeExpiries, 0, now)) {
    const done = await finishChallenge(ctx, id, 'expired', {}, (c) => c.expiresAt <= now)
    if (!done) await ctx.redis.zrem(ctx.keys.challengeExpiries, id)
  }
}

/** Cancel a user's open live challenges, both directions (they started a game or went offline). */
export async function cancelOpenLive(ctx: Ctx, userId: string, except?: string): Promise<void> {
  const all = [...(await pendingIn(ctx, ctx.keys.challengesOut(userId))), ...(await pendingIn(ctx, ctx.keys.challengesIn(userId)))]
  for (const c of all) if (c.id !== except && c.timeControl.kind === 'live') await finishChallenge(ctx, c.id, 'cancelled')
}
