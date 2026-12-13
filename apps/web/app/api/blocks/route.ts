import { NextResponse } from 'next/server'
import { db } from '@chess/db'
import { rest } from '@chess/protocol'
import { errorResponse, readJson, withUser } from '@/lib/server/http'
import { pairOf } from '@/lib/server/friend-ids'

/** Block: replaces any friendship/request with a `blocked` row owned by the blocker (spec 02). */
export const POST = withUser(async (req, user) => {
  const body = await readJson(req, rest.BlockCreate)
  if (!body || body.userId === user.id) return errorResponse('INVALID_PAYLOAD')
  const pair = pairOf(user.id, body.userId)
  await db().friendship.upsert({
    where: { userA_userB: pair },
    create: { ...pair, status: 'blocked', requestedBy: user.id },
    update: { status: 'blocked', requestedBy: user.id },
  })
  return NextResponse.json({ ok: true })
})
