import { requirePageUser } from '@/lib/auth/session'
import { PracticeStartScreen } from '@/features/practice/start-screen'

export const metadata = { title: 'Practice Arena' }

export default async function PracticePage() {
  await requirePageUser('/practice')
  return <PracticeStartScreen />
}
