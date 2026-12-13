import 'server-only'
import { db } from '@chess/db'
import { pairOf } from './friend-ids'
import { blockedIdsOf, toCards, userCardSelect } from './users'

export const MAX_FRIENDS = 1000

export async function listFriends(me: string) {
  const rows = await db().friendship.findMany({
    where: { status: { in: ['accepted', 'pending'] }, OR: [{ userA: me }, { userB: me }] },
  })
  const otherOf = (r: { userA: string; userB: string }) => (r.userA === me ? r.userB : r.userA)
  const ids = rows.map(otherOf)
  const users = await db().user.findMany({ where: { id: { in: ids } }, select: userCardSelect })
  const accepted = new Set(rows.filter((r) => r.status === 'accepted').map(otherOf))
  const cards = new Map((await toCards(users, accepted)).map((c) => [c.userId, c]))
  const order = { online: 0, playing: 1, offline: 2 } as const
  const friends = rows
    .filter((r) => r.status === 'accepted')
    .flatMap((r) => {
      const c = cards.get(otherOf(r))
      return c ? [{ ...c, lastSeenAt: null }] : []
    })
    .sort((a, b) => order[a.status] - order[b.status] || a.username.localeCompare(b.username))
  const incoming = rows
    .filter((r) => r.status === 'pending' && r.requestedBy !== me)
    .flatMap((r) => {
      const c = cards.get(otherOf(r))
      return c ? [{ requestId: otherOf(r), from: c }] : []
    })
  const outgoing = rows
    .filter((r) => r.status === 'pending' && r.requestedBy === me)
    .flatMap((r) => {
      const c = cards.get(otherOf(r))
      return c ? [{ requestId: otherOf(r), to: c }] : []
    })
  return { friends, incoming, outgoing }
}

export type RequestOutcome =
  | { kind: 'created'; requestId: string }
  | { kind: 'accepted'; requestId: string }
  | { kind: 'already'; requestId: string }
  | { kind: 'not_found' }
  | { kind: 'self' }
  | { kind: 'limit' }

/** Send a friend request. If the other user already asked us, this accepts it. */
export async function sendRequest(me: string, username: string): Promise<RequestOutcome> {
  const target = await db().user.findUnique({ where: { username: username.toLowerCase() }, select: { id: true } })
  if (!target) return { kind: 'not_found' }
  if (target.id === me) return { kind: 'self' }
  if ((await blockedIdsOf(me)).has(target.id)) return { kind: 'not_found' }
  const pair = pairOf(me, target.id)
  const requestId = target.id
  const existing = await db().friendship.findUnique({ where: { userA_userB: pair } })
  if (existing?.status === 'accepted' || (existing?.status === 'pending' && existing.requestedBy === me)) {
    return { kind: 'already', requestId }
  }
  if (existing?.status === 'pending') {
    await db().friendship.update({ where: { userA_userB: pair }, data: { status: 'accepted' } })
    return { kind: 'accepted', requestId }
  }
  const count = await db().friendship.count({ where: { status: 'accepted', OR: [{ userA: me }, { userB: me }] } })
  if (count >= MAX_FRIENDS) return { kind: 'limit' }
  await db().friendship.create({ data: { ...pair, status: 'pending', requestedBy: me } })
  return { kind: 'created', requestId }
}
