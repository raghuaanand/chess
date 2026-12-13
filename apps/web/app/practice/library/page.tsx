import { requirePageUser } from '@/lib/auth/session'
import { LibraryScreen } from '@/features/practice/library-screen'

export const metadata = { title: 'Game library' }

export default async function LibraryPage() {
  await requirePageUser('/practice/library')
  return <LibraryScreen />
}
