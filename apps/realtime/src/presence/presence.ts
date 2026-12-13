import type { PresenceStatus } from '@chess/protocol'
import type { Ctx } from '../ctx.js'
import { rooms } from '../keys.js'
import { friendIds } from '../social.js'

interface PresenceDoc {
  status: Exclude<PresenceStatus, 'offline'>
  gameId?: string
}

/** Current status as others see it (respects "Show me as offline"). */
export async function readPresence(ctx: Ctx, userId: string): Promise<{ status: PresenceStatus; gameId?: string }> {
  const raw = await ctx.redis.get(ctx.keys.presence(userId))
  if (!raw) return { status: 'offline' }
  return JSON.parse(raw) as PresenceDoc
}

async function liveGameOf(ctx: Ctx, userId: string): Promise<string | undefined> {
  const ids = await ctx.redis.smembers(ctx.keys.userGames(userId))
  return ids[0]
}

async function showsOnline(ctx: Ctx, userId: string): Promise<boolean> {
  const p = await ctx.db.profile.findUnique({ where: { userId }, select: { showOnline: true } })
  return p?.showOnline ?? true
}

async function notifyFriends(ctx: Ctx, userId: string, status: PresenceStatus, gameId?: string) {
  const visible = status === 'offline' || (await showsOnline(ctx, userId))
  const payload = visible ? { userId, status, ...(gameId ? { gameId } : {}) } : { userId, status: 'offline' as const }
  for (const f of await friendIds(ctx, userId)) ctx.io.to(rooms.user(f)).emit('presence:update', payload)
}

/** Heartbeat / connect: refresh the TTL key; tell friends if the status changed. */
export async function touchPresence(ctx: Ctx, userId: string): Promise<void> {
  const gameId = await liveGameOf(ctx, userId)
  const doc: PresenceDoc = gameId ? { status: 'playing', gameId } : { status: 'online' }
  const key = ctx.keys.presence(userId)
  const prev = await ctx.redis.set(key, JSON.stringify(doc), 'PX', ctx.cfg.presenceTtlMs, 'GET')
  const prevDoc = prev ? (JSON.parse(prev) as PresenceDoc) : null
  if (!prevDoc || prevDoc.status !== doc.status || prevDoc.gameId !== doc.gameId) {
    await notifyFriends(ctx, userId, doc.status, doc.gameId)
  }
}

/** Game start/end: recompute only if the user is online. */
export async function refreshPresence(ctx: Ctx, userId: string): Promise<void> {
  if (await ctx.redis.exists(ctx.keys.presence(userId))) await touchPresence(ctx, userId)
}

export async function isOnline(ctx: Ctx, userId: string): Promise<boolean> {
  return (await ctx.redis.exists(ctx.keys.presence(userId))) === 1
}

/** The user's last socket is gone (after the grace period). */
export async function goOffline(ctx: Ctx, userId: string): Promise<void> {
  const removed = await ctx.redis.del(ctx.keys.presence(userId))
  if (removed) await notifyFriends(ctx, userId, 'offline')
}

export async function userHasSockets(ctx: Ctx, userId: string): Promise<boolean> {
  const sockets = await ctx.io.in(rooms.user(userId)).fetchSockets()
  return sockets.length > 0
}
