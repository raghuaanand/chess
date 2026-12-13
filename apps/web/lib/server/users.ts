import 'server-only'
import { db, type Category } from '@chess/db'
import type { z } from 'zod'
import type { rest } from '@chess/protocol'
import { isProvisional } from '@chess/rating'
import { getPresence } from './presence'
import { pairOf } from './friend-ids'

type UserCard = z.input<typeof rest.UserCard>

export const CATEGORY_ORDER: Category[] = ['bullet', 'blitz', 'rapid', 'daily']

type UserRow = {
  id: string
  username: string | null
  displayUsername: string | null
  image: string | null
  profile: { country: string | null; avatarUrl: string | null; showOnline: boolean } | null
  ratings: { category: Category; rating: number; gamesPlayed: number }[]
}

export const userCardSelect = {
  id: true,
  username: true,
  displayUsername: true,
  image: true,
  profile: { select: { country: true, avatarUrl: true, showOnline: true } },
  ratings: { select: { category: true, rating: true, gamesPlayed: true } },
} as const

export const displayName = (u: { username: string | null; displayUsername: string | null }): string =>
  u.displayUsername ?? u.username ?? 'deleted'

/** Blitz rating if the player has blitz games, else their most-played category, else blitz. */
export function headlineRating(ratings: UserRow['ratings']): { rating: number; category: Category } | null {
  if (ratings.length === 0) return null
  const blitz = ratings.find((r) => r.category === 'blitz')
  if (blitz && blitz.gamesPlayed > 0) return { rating: blitz.rating, category: 'blitz' }
  const most = [...ratings].sort((a, b) => b.gamesPlayed - a.gamesPlayed)[0]
  if (most && most.gamesPlayed > 0) return { rating: most.rating, category: most.category }
  return blitz ? { rating: blitz.rating, category: 'blitz' } : { rating: ratings[0]!.rating, category: ratings[0]!.category }
}

/** Ids of users whose friendship with `me` is accepted. */
export async function friendIdsOf(me: string): Promise<Set<string>> {
  const rows = await db().friendship.findMany({
    where: { status: 'accepted', OR: [{ userA: me }, { userB: me }] },
    select: { userA: true, userB: true },
  })
  return new Set(rows.map((r) => (r.userA === me ? r.userB : r.userA)))
}

/** Users that `me` blocked or that blocked `me` (both are hidden from each other). */
export async function blockedIdsOf(me: string): Promise<Set<string>> {
  const rows = await db().friendship.findMany({
    where: { status: 'blocked', OR: [{ userA: me }, { userB: me }] },
    select: { userA: true, userB: true },
  })
  return new Set(rows.map((r) => (r.userA === me ? r.userB : r.userA)))
}

export async function isBlockedBetween(a: string, b: string): Promise<boolean> {
  const row = await db().friendship.findUnique({ where: { userA_userB: pairOf(a, b) }, select: { status: true } })
  return row?.status === 'blocked'
}

export async function toCards(rows: UserRow[], friendIds: ReadonlySet<string>): Promise<UserCard[]> {
  const hidden = new Set(rows.filter((r) => r.profile && !r.profile.showOnline).map((r) => r.id))
  const presence = await getPresence(
    rows.map((r) => r.id),
    hidden,
  )
  return rows.map((r) => {
    const head = headlineRating(r.ratings)
    const p = presence.get(r.id) ?? { status: 'offline' as const }
    return {
      userId: r.id,
      username: displayName(r),
      avatarUrl: r.profile?.avatarUrl ?? r.image ?? null,
      country: r.profile?.country ?? null,
      status: p.status,
      ...(p.gameId ? { gameId: p.gameId } : {}),
      rating: head?.rating ?? null,
      ratingCategory: head?.category ?? null,
      isFriend: friendIds.has(r.id),
    }
  })
}

export function ratingSnapshots(ratings: { category: Category; rating: number; rd: number; gamesPlayed: number }[]) {
  return CATEGORY_ORDER.flatMap((c) => {
    const r = ratings.find((x) => x.category === c)
    return r ? [{ category: c, rating: r.rating, rd: r.rd, gamesPlayed: r.gamesPlayed, provisional: isProvisional(r.gamesPlayed) }] : []
  })
}

/** Order search results: friends, then online/playing, then exact match, then alphabetical (spec 02). */
export function orderSearchResults<T extends { username: string; isFriend: boolean; status: string }>(cards: T[], q: string): T[] {
  const ql = q.toLowerCase()
  const rank = (c: T) => [c.isFriend ? 0 : 1, c.status === 'offline' ? 1 : 0, c.username.toLowerCase() === ql ? 0 : 1] as const
  return [...cards].sort((a, b) => {
    const ra = rank(a)
    const rb = rank(b)
    for (let i = 0; i < ra.length; i++) if (ra[i] !== rb[i]) return ra[i]! - rb[i]!
    return a.username.toLowerCase().localeCompare(b.username.toLowerCase())
  })
}
