import { rest } from '@chess/protocol'
import { errorResponse, okResponse, readJson, withUser } from '@/lib/server/http'
import { rateLimit } from '@/lib/server/redis'
import { createPractice } from '@/lib/server/practice'

// POST /api/practice → 201 { practiceId } (spec 07). Web writes the Redis practice document that
// apps/realtime's practice:* handlers then drive (see docs/features/07 "Creating a session").
export const POST = withUser(async (req, user) => {
  const body = await readJson(req, rest.PracticeCreateRequest)
  if (!body) return errorResponse('INVALID_PAYLOAD')
  if (!(await rateLimit(`practice:${user.id}`, 30, 60))) return errorResponse('RATE_LIMITED')
  const r = await createPractice(user.id, body)
  if (!r.ok) return errorResponse('INVALID_PAYLOAD', r.message)
  return okResponse(rest.PracticeCreateResponse, { practiceId: r.doc.id }, 201)
})
