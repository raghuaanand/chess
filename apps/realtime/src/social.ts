import type { Ctx } from './ctx.js'

const pair = (a: string, b: string) => (a < b ? { userA: a, userB: b } : { userA: b, userB: a })

/** True if either user blocked the other (spec 02: answer with a generic error, never say "blocked"). */
export async function isBlockedBetween(ctx: Ctx, a: string, b: string): Promise<boolean> {
  const row = await ctx.db.friendship.findUnique({ where: { userA_userB: pair(a, b) }, select: { status: true } })
  return row?.status === 'blocked'
}

export async function friendIds(ctx: Ctx, userId: string): Promise<string[]> {
  const rows = await ctx.db.friendship.findMany({
    where: { status: 'accepted', OR: [{ userA: userId }, { userB: userId }] },
    select: { userA: true, userB: true },
  })
  return rows.map((r) => (r.userA === userId ? r.userB : r.userA))
}
