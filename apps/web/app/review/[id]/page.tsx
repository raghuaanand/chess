import { notFound } from 'next/navigation'
import { db } from '@chess/db'
import { requirePageUser } from '@/lib/auth/session'
import { loadReview } from '@/lib/server/reviews'
import { ReviewScreen, type ReviewGameInfo } from '@/features/review/review-screen'

export const metadata = { title: 'Game review' }

export default async function ReviewPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const user = await requirePageUser(`/review/${id}`)
  const g = await db().game.findUnique({
    where: { id },
    include: {
      white: { select: { username: true, displayUsername: true } },
      black: { select: { username: true, displayUsername: true } },
      moves: { select: { uci: true, san: true }, orderBy: { ply: 'asc' } },
    },
  })
  if (!g || g.status !== 'ended') notFound()
  const name = (u: { username: string | null; displayUsername: string | null } | null) =>
    u ? (u.displayUsername ?? u.username ?? 'Player') : `Computer${g.computerLevel ? ` (level ${g.computerLevel})` : ''}`
  const game: ReviewGameInfo = {
    gameId: g.id,
    white: { name: name(g.white), rating: g.whiteRatingBefore },
    black: { name: name(g.black), rating: g.blackRatingBefore },
    result: g.result,
    termination: g.termination,
    initialFen: g.initialFen,
    moves: g.moves,
    you: g.whiteId === user.id ? 'w' : g.blackId === user.id ? 'b' : null,
    source: g.source,
  }
  return <ReviewScreen game={game} initial={await loadReview(id)} />
}
