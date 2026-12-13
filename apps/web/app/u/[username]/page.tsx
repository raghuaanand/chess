import { notFound, redirect } from 'next/navigation'
import { Card, CardTitle, RatingChip, Avatar } from '@chess/ui'
import { getSessionUser } from '@/lib/auth/session'
import { loadPublicProfile, loadRecentGames } from '@/lib/server/profiles'
import { RecentGames } from '@/components/games/recent-games'
import { ProfileActions, LivePresence } from './profile-actions'

const LABEL = { bullet: 'Bullet', blitz: 'Blitz', rapid: 'Rapid', daily: 'Daily' } as const

export async function generateMetadata({ params }: { params: Promise<{ username: string }> }) {
  return { title: (await params).username }
}

export default async function ProfilePage({ params }: { params: Promise<{ username: string }> }) {
  const { username } = await params
  const viewer = await getSessionUser()
  if (viewer && !viewer.onboarded) redirect('/onboarding')
  const p = await loadPublicProfile(username, viewer?.id ?? null)
  if (!p) notFound()
  const { games } = await loadRecentGames(p.userId, { take: 15 })
  const isMe = viewer?.id === p.userId
  return (
    <div className="space-y-6">
      <Card className="flex flex-wrap items-center gap-4">
        <Avatar name={p.username} src={p.profile.avatarUrl} size={64} />
        <div className="min-w-0 flex-1">
          <h1 className="flex items-center gap-2 text-2xl font-semibold">
            {p.username}
            <LivePresence userId={p.userId} initial={p.status} />
          </h1>
          {p.profile.displayName ? <p className="text-muted">{p.profile.displayName}</p> : null}
          <p className="text-xs text-muted">Joined {new Date(p.createdAt).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' })}</p>
        </div>
        {viewer && !isMe ? <ProfileActions user={{ userId: p.userId, username: p.username }} friendship={p.friendship} /> : null}
      </Card>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {(['bullet', 'blitz', 'rapid', 'daily'] as const).map((c) => {
          const r = p.ratings.find((x) => x.category === c)
          return (
            <Card key={c} className="p-4">
              <div className="text-xs font-semibold uppercase tracking-wide text-muted">{LABEL[c]}</div>
              <div className="mt-1 text-2xl font-semibold">
                <RatingChip rating={r?.rating ?? null} provisional={r?.provisional ?? false} />
              </div>
              <div className="text-xs text-muted">{r ? `${r.gamesPlayed} rated game${r.gamesPlayed === 1 ? '' : 's'}` : 'No rating yet'}</div>
            </Card>
          )
        })}
      </div>

      <Card>
        <CardTitle>Rating history</CardTitle>
        {/* Placeholder: chart reads GET /api/users/:username/ratings/:category/history (W2 / later phase). */}
        <div className="mt-3 flex h-40 items-center justify-center rounded-md border border-dashed border-border text-sm text-muted">
          The rating chart appears after the first rated game.
        </div>
      </Card>

      <Card>
        <CardTitle>Recent games</CardTitle>
        <div className="mt-3">
          <RecentGames games={games} userId={p.userId} />
        </div>
      </Card>
    </div>
  )
}
