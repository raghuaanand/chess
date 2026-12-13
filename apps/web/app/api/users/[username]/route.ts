import { rest } from '@chess/protocol'
import { getSessionUser } from '@/lib/auth/session'
import { errorResponse, okResponse } from '@/lib/server/http'
import { loadPublicProfile } from '@/lib/server/profiles'

export async function GET(_req: Request, { params }: { params: Promise<{ username: string }> }) {
  const { username } = await params
  const viewer = await getSessionUser()
  const p = await loadPublicProfile(username, viewer?.id ?? null)
  if (!p) return errorResponse('NOT_FOUND')
  return okResponse(rest.PublicUserResponse, {
    userId: p.userId,
    username: p.username,
    profile: p.profile,
    ratings: p.ratings,
    status: p.status,
    isFriend: p.isFriend,
    createdAt: p.createdAt,
  })
}
