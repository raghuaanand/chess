import 'server-only'
import { db, type Category } from '@chess/db'
import { getPresence } from './presence'
import { displayName, friendIdsOf, isBlockedBetween, ratingSnapshots } from './users'

/** Public profile data, shared by the REST route and the server-rendered profile page. */
export async function loadPublicProfile(usernameParam: string, viewerId: string | null) {
  const user = await db().user.findUnique({
    where: { username: usernameParam.toLowerCase() },
    include: { profile: true, ratings: true },
  })
  if (!user || !user.username) return null
  if (viewerId && viewerId !== user.id && (await isBlockedBetween(viewerId, user.id))) return null
  const hidden = user.profile && !user.profile.showOnline ? new Set([user.id]) : new Set<string>()
  const presence = (await getPresence([user.id], hidden)).get(user.id) ?? { status: 'offline' as const }
  const friends = viewerId ? await friendIdsOf(viewerId) : new Set<string>()
  let friendship: 'none' | 'friends' | 'outgoing' | 'incoming' = 'none'
  if (viewerId && viewerId !== user.id) {
    const pair = viewerId < user.id ? { userA: viewerId, userB: user.id } : { userA: user.id, userB: viewerId }
    const row = await db().friendship.findUnique({ where: { userA_userB: pair } })
    if (row?.status === 'accepted') friendship = 'friends'
    else if (row?.status === 'pending') friendship = row.requestedBy === viewerId ? 'outgoing' : 'incoming'
  }
  return {
    userId: user.id,
    username: displayName(user),
    profile: {
      displayName: user.profile?.displayName ?? null,
      country: user.profile?.country ?? null,
      bio: user.profile?.bio ?? null,
      avatarUrl: user.profile?.avatarUrl ?? user.image ?? null,
    },
    ratings: ratingSnapshots(user.ratings),
    status: presence.status,
    gameId: presence.gameId,
    isFriend: friends.has(user.id),
    friendship,
    createdAt: user.createdAt.toISOString(),
  }
}

export type GameRow = Awaited<ReturnType<typeof loadRecentGames>>['games'][number]

/** Finished games of a user, newest first, with cursor = endedAt ISO + id. */
export async function loadRecentGames(
  userId: string,
  opts: { cursor?: string; category?: Category; result?: 'win' | 'loss' | 'draw'; take?: number } = {},
) {
  const take = opts.take ?? 20
  const [cursorAt, cursorId] = opts.cursor ? opts.cursor.split('|') : []
  const resultFilter =
    opts.result === 'draw'
      ? { result: '1/2-1/2' }
      : opts.result === 'win'
        ? { OR: [{ whiteId: userId, result: '1-0' }, { blackId: userId, result: '0-1' }] }
        : opts.result === 'loss'
          ? { OR: [{ whiteId: userId, result: '0-1' }, { blackId: userId, result: '1-0' }] }
          : {}
  const rows = await db().game.findMany({
    where: {
      AND: [
        { OR: [{ whiteId: userId }, { blackId: userId }] },
        { status: 'ended' },
        opts.category ? { category: opts.category } : {},
        resultFilter,
        cursorAt && cursorId
          ? { OR: [{ endedAt: { lt: new Date(cursorAt) } }, { endedAt: new Date(cursorAt), id: { lt: cursorId } }] }
          : {},
      ],
    },
    orderBy: [{ endedAt: 'desc' }, { id: 'desc' }],
    take: take + 1,
    include: {
      white: { select: { id: true, username: true, displayUsername: true } },
      black: { select: { id: true, username: true, displayUsername: true } },
    },
  })
  const page = rows.slice(0, take)
  const last = page[page.length - 1]
  const nextCursor = rows.length > take && last?.endedAt ? `${last.endedAt.toISOString()}|${last.id}` : null
  return { games: page, nextCursor }
}

export async function userIdByUsername(username: string): Promise<string | null> {
  const u = await db().user.findUnique({ where: { username: username.toLowerCase() }, select: { id: true } })
  return u?.id ?? null
}
