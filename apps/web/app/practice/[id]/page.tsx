import { requirePageUser } from '@/lib/auth/session'
import { PracticePlayScreen } from '@/features/practice/play-screen'

export const metadata = { title: 'Practice' }

export default async function PracticeGamePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  await requirePageUser(`/practice/${id}`)
  return <PracticePlayScreen practiceId={id} />
}
