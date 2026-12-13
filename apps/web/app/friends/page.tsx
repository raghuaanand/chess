import { requirePageUser } from '@/lib/auth/session'
import { FriendsView } from './friends-view'

export const metadata = { title: 'Friends' }

export default async function FriendsPage() {
  await requirePageUser('/friends')
  return <FriendsView />
}
