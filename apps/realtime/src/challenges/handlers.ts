import { categoryOf, isAllowedTimeControl } from '@chess/chess-core'
import { randomUUID } from 'node:crypto'
import { casGet, casSet } from '../cas.js'
import { on, reject } from '../command.js'
import type { AppSocket, Ctx } from '../ctx.js'
import { colourFor, createGame, newGameId } from '../games/create.js'
import { rooms } from '../keys.js'
import { playerInfo } from '../players.js'
import { isOnline } from '../presence/presence.js'
import type { RateLimiter } from '../rate-limit.js'
import { isBlockedBetween } from '../social.js'
import {
  cancelOpenLive,
  finishChallenge,
  getChallenge,
  pendingIn,
  toView,
  type ChallengeRecord,
} from './store.js'

async function inLiveGame(ctx: Ctx, userId: string) {
  return (await ctx.redis.scard(ctx.keys.userGames(userId))) > 0
}

const RELEASE_LUA = `if redis.call('GET', KEYS[1]) == ARGV[1] then return redis.call('DEL', KEYS[1]) end return 0`

/**
 * Hold a short lock on both players while a live game is being started, so two challenges between the same
 * people (or a player accepting two at once) can never start two games (spec 02 acceptance test 4).
 */
async function withStartLocks<T>(ctx: Ctx, userIds: string[], fn: () => Promise<T>): Promise<T | null> {
  const token = `${ctx.cfg.instanceId}:${Math.random()}`
  const keys = [...userIds].sort().map((id) => `${ctx.keys.userGames(id)}:starting`)
  const got: string[] = []
  try {
    for (const k of keys) {
      if ((await ctx.redis.set(k, token, 'PX', 10_000, 'NX')) !== 'OK') return null
      got.push(k)
    }
    return await fn()
  } finally {
    for (const k of got) await ctx.redis.eval(RELEASE_LUA, 1, k, token)
  }
}

export function registerChallengeHandlers(ctx: Ctx, socket: AppSocket, limiter: RateLimiter) {
  const me = socket.data.userId

  on(ctx, socket, limiter, 'challenge:create', async ({ toUserId, timeControl, colour, rated, evalOptIn }) => {
    if (toUserId === me) reject('NOT_ALLOWED')
    if (rated && evalOptIn) reject('NOT_ALLOWED') // also refused by the protocol schema
    if (!isAllowedTimeControl(timeControl)) reject('INVALID_TIME_CONTROL')
    const users = await ctx.db.user.findMany({
      where: { id: { in: [me, toUserId] } },
      select: { id: true, emailVerified: true },
    })
    const to = users.find((u) => u.id === toUserId)
    const from = users.find((u) => u.id === me)
    if (!to || !from) reject('CHALLENGE_UNAVAILABLE')
    if (await isBlockedBetween(ctx, me, toUserId)) reject('CHALLENGE_UNAVAILABLE')
    if (timeControl.kind === 'live' && !(await isOnline(ctx, toUserId))) reject('RECIPIENT_OFFLINE')
    if (rated && ctx.cfg.ratedNeedsVerifiedEmail && !(to!.emailVerified && from!.emailVerified))
      reject('EMAIL_NOT_VERIFIED')

    const open = await pendingIn(ctx, ctx.keys.challengesOut(me))
    // One open challenge per recipient: a new one replaces the old.
    for (const c of open.filter((c) => c.toUserId === toUserId)) await finishChallenge(ctx, c.id, 'cancelled')
    if (open.filter((c) => c.toUserId !== toUserId).length >= ctx.cfg.maxOpenChallenges)
      reject('TOO_MANY_CHALLENGES')

    const info = await playerInfo(ctx, me, categoryOf(timeControl))
    if (!info) reject('UNAUTHORIZED')
    const now = ctx.cfg.now()
    const ttl = timeControl.kind === 'live' ? ctx.cfg.liveChallengeTtlMs : ctx.cfg.dailyChallengeTtlMs
    const c: ChallengeRecord = {
      id: randomUUID().replace(/-/g, '').slice(0, 16),
      from: info!,
      toUserId,
      timeControl,
      colour,
      rated,
      ...(evalOptIn && !rated ? { evalOptIn: true } : {}),
      status: 'pending',
      createdAt: now,
      expiresAt: now + ttl,
    }
    await casSet(ctx.redis, ctx.keys.challenge(c.id), 0, c, ttl + 60_000)
    await ctx.redis
      .multi()
      .sadd(ctx.keys.challengesOut(me), c.id)
      .sadd(ctx.keys.challengesIn(toUserId), c.id)
      .zadd(ctx.keys.challengeExpiries, c.expiresAt, c.id)
      .exec()
    ctx.io.to(rooms.user(toUserId)).emit('challenge:received', { challenge: toView(c) })
    return { ok: true, challengeId: c.id, expiresAt: c.expiresAt }
  })

  on(ctx, socket, limiter, 'challenge:cancel', async ({ challengeId }) => {
    const c = await getChallenge(ctx, challengeId)
    if (!c || c.from.userId !== me) reject('NOT_FOUND')
    if (!(await finishChallenge(ctx, challengeId, 'cancelled', {}, (x) => x.from.userId === me)))
      reject('CHALLENGE_EXPIRED')
    return { ok: true }
  })

  on(ctx, socket, limiter, 'challenge:decline', async ({ challengeId, reason }) => {
    const c = await getChallenge(ctx, challengeId)
    if (!c || c.toUserId !== me) reject('NOT_FOUND')
    const done = await finishChallenge(
      ctx,
      challengeId,
      'declined',
      reason ? { reason } : {},
      (x) => x.toUserId === me,
    )
    if (!done) reject('CHALLENGE_EXPIRED')
    return { ok: true }
  })

  on(ctx, socket, limiter, 'challenge:accept', async ({ challengeId }) => {
    const cur = await casGet<ChallengeRecord>(ctx.redis, ctx.keys.challenge(challengeId))
    const c = cur?.doc
    if (!c || c.toUserId !== me) reject('NOT_FOUND')
    // Idempotent retry: same game id.
    if (c!.status === 'accepted' && c!.gameId) return { ok: true, gameId: c!.gameId }
    if (c!.status !== 'pending' || c!.expiresAt <= ctx.cfg.now()) reject('CHALLENGE_EXPIRED')
    const live = c!.timeControl.kind === 'live'
    const run = () => acceptNow(ctx, challengeId, me, live)
    const res = live ? await withStartLocks(ctx, [me, c!.from.userId], run) : await run()
    if (res === null) reject('ALREADY_IN_GAME')
    return { ok: true, gameId: res! }
  })
}

/** Accept (caller holds the start locks for live games). Returns the game id. */
async function acceptNow(ctx: Ctx, challengeId: string, me: string, live: boolean): Promise<string> {
  const c = await getChallenge(ctx, challengeId)
  if (!c) return reject('NOT_FOUND')
  if (live && ((await inLiveGame(ctx, me)) || (await inLiveGame(ctx, c.from.userId))))
    reject('ALREADY_IN_GAME')
  const gameId = newGameId()
  const now = ctx.cfg.now()
  const done = await finishChallenge(
    ctx,
    challengeId,
    'accepted',
    { gameId },
    (x) => x.toUserId === me && x.expiresAt > now,
  )
  if (!done) {
    const again = await getChallenge(ctx, challengeId)
    if (again?.status === 'accepted' && again.gameId) return again.gameId
    return reject('CHALLENGE_EXPIRED')
  }
  const senderColour = colourFor(done.colour)
  const [whiteId, blackId] = senderColour === 'w' ? [done.from.userId, me] : [me, done.from.userId]
  await createGame(
    ctx,
    {
      whiteId,
      blackId,
      timeControl: done.timeControl,
      rated: done.rated,
      evalOptIn: done.evalOptIn === true && !done.rated,
      challengeId,
    },
    gameId,
  )
  if (done.timeControl.kind === 'live') {
    await cancelOpenLive(ctx, me, challengeId)
    await cancelOpenLive(ctx, done.from.userId, challengeId)
  }
  return gameId
}

/** On connect: re-send pending incoming challenges so a reloaded page shows its pop-ups. */
export async function resendPending(ctx: Ctx, socket: AppSocket): Promise<void> {
  const now = ctx.cfg.now()
  for (const c of await pendingIn(ctx, ctx.keys.challengesIn(socket.data.userId))) {
    if (c.expiresAt > now) socket.emit('challenge:received', { challenge: toView(c) })
  }
}
