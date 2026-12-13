import { NextResponse } from 'next/server'
import { db } from '@chess/db'
import { rest } from '@chess/protocol'
import { errorResponse, readJson, withUser } from '@/lib/server/http'

export const PATCH = withUser(async (req, user) => {
  const body = await readJson(req, rest.ProfilePatchRequest)
  if (!body) return errorResponse('INVALID_PAYLOAD')
  await db().profile.upsert({ where: { userId: user.id }, create: { userId: user.id, ...body }, update: body })
  return NextResponse.json({ ok: true })
})
