import Link from 'next/link'
import { redirect } from 'next/navigation'
import { Brain, Swords, Target, Users } from 'lucide-react'
import { Card, CardDescription, CardTitle } from '@chess/ui'
import { getSessionUser } from '@/lib/auth/session'
import { loadRecentGames } from '@/lib/server/profiles'
import { RecentGames } from '@/components/games/recent-games'
import { FriendsOnline } from '@/features/friends/friends-online'

export default async function HomePage() {
  const user = await getSessionUser()
  if (!user) return <Landing />
  if (!user.onboarded) redirect('/onboarding')
  const { games } = await loadRecentGames(user.id, { take: 10 })
  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_20rem]">
      <div className="space-y-6">
        <div className="grid gap-4 sm:grid-cols-2">
          <Card>
            <CardTitle className="flex items-center gap-2">
              <Swords className="size-5 text-accent" /> Play a friend
            </CardTitle>
            <CardDescription className="mt-1">
              Open a friend&apos;s profile or the list on the right and press Challenge. They get a pop-up to accept.
            </CardDescription>
            <Link href="/friends" className="mt-4 inline-block text-sm text-accent hover:underline">
              Manage friends →
            </Link>
          </Card>
          <Card>
            <CardTitle className="flex items-center gap-2">
              <Target className="size-5 text-accent" /> Practice
            </CardTitle>
            <CardDescription className="mt-1">Start from any position or a real game, and play on against the computer.</CardDescription>
            <div className="mt-4 flex gap-4 text-sm">
              <Link href="/practice" className="text-accent hover:underline">
                Open Practice Arena →
              </Link>
              <Link href="/practice/library" className="text-accent hover:underline">
                Game library →
              </Link>
            </div>
          </Card>
        </div>
        <Card>
          <CardTitle>Recent games</CardTitle>
          <div className="mt-3">
            <RecentGames games={games} userId={user.id} />
          </div>
        </Card>
      </div>
      <Card className="h-fit">
        <CardTitle className="flex items-center gap-2">
          <Users className="size-5 text-accent" /> Friends
        </CardTitle>
        <div className="mt-3">
          <FriendsOnline compact />
        </div>
      </Card>
    </div>
  )
}

function Landing() {
  const features = [
    { Icon: Swords, title: 'Play friends live', text: 'Search a player, send a challenge, and start the moment they accept.' },
    { Icon: Brain, title: 'See who is winning', text: 'A live win probability built from engine evaluation, ratings and the clocks.' },
    { Icon: Target, title: 'Review and practise', text: 'Every move classified, accuracy for both sides, and practice from any position.' },
  ]
  return (
    <div className="py-10">
      <section className="mx-auto max-w-2xl text-center">
        <h1 className="text-4xl font-semibold tracking-tight sm:text-5xl">Chess with your friends, and a coach after every game.</h1>
        <p className="mt-4 text-lg text-muted">Fair clocks, real ratings, honest win chances, and a full review when the game ends.</p>
        <div className="mt-8 flex justify-center gap-3">
          <Link href="/signup" className="rounded-md bg-accent px-5 py-2.5 font-medium text-accent-contrast shadow-[var(--glow-accent)]">
            Create a free account
          </Link>
          <Link href="/login" className="rounded-md border border-border px-5 py-2.5 hover:bg-elevated">
            Log in
          </Link>
        </div>
      </section>
      <section className="mt-16 grid gap-4 sm:grid-cols-3">
        {features.map(({ Icon, title, text }) => (
          <Card key={title}>
            <Icon className="size-6 text-accent" aria-hidden />
            <CardTitle className="mt-3">{title}</CardTitle>
            <CardDescription className="mt-1">{text}</CardDescription>
          </Card>
        ))}
      </section>
    </div>
  )
}
