import { withUser } from '@/lib/server/http'
import { answerRequest } from '@/lib/server/friend-actions'

export const POST = withUser<{ params: Promise<{ id: string }> }>(async (_req, user, { params }) =>
  answerRequest(user.id, (await params).id, false),
)
