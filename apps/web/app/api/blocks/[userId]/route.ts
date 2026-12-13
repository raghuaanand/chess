import { NextResponse } from 'next/server'
import { db } from '@chess/db'
import { rest } from '@chess/protocol'
import { errorResponse, withUser } from '@/lib/server/http'
import { pairOf } from '@/lib/server/friend-ids'

/** Unblock: only the user who blocked can remove the block. */
export const DELETE = withUser<{ params: Promise<{ userId: string }> }>(async (_req, user, { params }) => {
  const p = rest.UserIdParams.safeParse(await params)
  if (!p.success) return errorResponse('INVALID_PAYLOAD')
  await db().friendship.deleteMany({ where: { ...pairOf(user.id, p.data.userId), status: 'blocked', requestedBy: user.id } })
  return NextResponse.json({ ok: true })
})
