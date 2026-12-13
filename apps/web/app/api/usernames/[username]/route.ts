import { NextResponse } from 'next/server'
import { db } from '@chess/db'
import { Username } from '@chess/protocol'
import { usernameProblem } from '@/lib/username-text'
import { rateLimit } from '@/lib/server/redis'

/** Live availability check for the sign-up form. Same rules as protocol `Username`; case-insensitive. */
export async function GET(req: Request, { params }: { params: Promise<{ username: string }> }) {
  const { username } = await params
  const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ?? 'local'
  if (!(await rateLimit(`username-check:${ip}`, 60, 60))) {
    return NextResponse.json({ ok: false, code: 'RATE_LIMITED' }, { status: 429 })
  }
  const parsed = Username.safeParse(username)
  if (!parsed.success) {
    return NextResponse.json({ available: false, reason: usernameProblem(username) ?? 'Not allowed' })
  }
  const taken = await db().user.findUnique({ where: { username: username.toLowerCase() }, select: { id: true } })
  return NextResponse.json(taken ? { available: false, reason: 'That username is taken' } : { available: true })
}
