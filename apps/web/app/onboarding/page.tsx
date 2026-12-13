import { redirect } from 'next/navigation'
import { ONBOARDING_LEVELS } from '@chess/rating'
import { getSessionUser } from '@/lib/auth/session'
import { LevelPicker } from './level-picker'

export const metadata = { title: "What's your level?" }

export default async function OnboardingPage() {
  const user = await getSessionUser()
  if (!user) redirect('/login?next=/onboarding')
  if (user.onboarded) redirect('/')
  const levels = (['new', 'beginner', 'intermediate', 'advanced'] as const).map((id) => ({
    id,
    label: ONBOARDING_LEVELS[id].label,
    description: ONBOARDING_LEVELS[id].description,
    rating: ONBOARDING_LEVELS[id].rating,
  }))
  return <LevelPicker levels={levels} needsUsername={!user.username} />
}
