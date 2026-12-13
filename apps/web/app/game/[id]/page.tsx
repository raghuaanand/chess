import { requirePageUser } from '@/lib/auth/session'
import { GamePlaceholder } from './game-placeholder'

export const metadata = { title: 'Game' }

/** Placeholder: the live game screen (board, clocks, moves, actions) is built by W2. */
export default async function GamePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  await requirePageUser(`/game/${id}`)
  return <GamePlaceholder gameId={id} />
}
