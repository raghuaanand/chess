import { NextResponse } from 'next/server'
import { db } from '@chess/db'
import { rest } from '@chess/protocol'
import { errorResponse, withUser } from '@/lib/server/http'
import { pairOf } from '@/lib/server/friend-ids'

/** Remove a friend, or cancel/clear a pending request either way. Blocks are not touched here. */
export const DELETE = withUser<{ params: Promise<{ userId: string }> }>(async (_req, user, { params }) => {
  const p = rest.UserIdParams.safeParse(await params)
  if (!p.success) return errorResponse('INVALID_PAYLOAD')
  await db().friendship.deleteMany({
    where: { ...pairOf(user.id, p.data.userId), status: { in: ['accepted', 'pending'] } },
  })
  return NextResponse.json({ ok: true })
})
