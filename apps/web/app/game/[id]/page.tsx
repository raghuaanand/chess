import type { Metadata } from 'next'
import { requirePageUser } from '@/lib/auth/session'
import { GameScreen } from '@/features/game/game-screen'

export const metadata: Metadata = { title: 'Game' }

export default async function GamePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  await requirePageUser(`/game/${id}`)
  return <GameScreen gameId={id} />
}
