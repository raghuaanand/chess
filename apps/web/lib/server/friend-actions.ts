import 'server-only'
import { NextResponse } from 'next/server'
import { db } from '@chess/db'
import { rest } from '@chess/protocol'
import { errorResponse } from './http'
import { pairOf } from './friend-ids'

/** Accept or decline an incoming request. Only the recipient may answer, only while pending. */
export async function answerRequest(me: string, rawId: string, accept: boolean): Promise<Response> {
  const parsed = rest.FriendRequestParams.safeParse({ id: rawId })
  if (!parsed.success || parsed.data.id === me) return errorResponse('NOT_FOUND')
  // The request id is the requester's user id (see friend-ids.ts).
  const pair = pairOf(me, parsed.data.id)
  const row = await db().friendship.findUnique({ where: { userA_userB: pair } })
  if (!row || row.status !== 'pending' || row.requestedBy !== parsed.data.id) return errorResponse('NOT_FOUND')
  if (accept) await db().friendship.update({ where: { userA_userB: pair }, data: { status: 'accepted' } })
  else await db().friendship.delete({ where: { userA_userB: pair } })
  return NextResponse.json({ ok: true })
}
