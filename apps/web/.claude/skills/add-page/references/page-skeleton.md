# Page skeleton

```tsx
// app/profile/[username]/page.tsx
import { notFound } from 'next/navigation'
import { getProfileByUsername } from '@/features/profile/server'
import { ProfileHeader } from '@/features/profile/components/ProfileHeader'
import { ChallengeButton } from '@/features/challenge/components/ChallengeButton' // "use client"

export const dynamic = 'force-dynamic'

export async function generateMetadata({ params }: { params: Promise<{ username: string }> }) {
  const { username } = await params
  return { title: `${username} · Profile` }
}

export default async function ProfilePage({ params }: { params: Promise<{ username: string }> }) {
  const { username } = await params
  const profile = await getProfileByUsername(username)
  if (!profile) notFound()
  return (
    <main className="mx-auto max-w-5xl px-4 py-6">
      <ProfileHeader profile={profile} />
      <ChallengeButton toUserId={profile.userId} />
    </main>
  )
}
```

```tsx
// app/profile/[username]/loading.tsx
import { Skeleton } from '@chess/ui'
export default function Loading() { return <Skeleton className="h-40 w-full" /> }
```

```ts
// app/api/friends/route.ts
import { FriendRequestBody } from '@chess/protocol'
export async function POST(req: Request) {
  const user = await requireUserApi(req)
  const parsed = FriendRequestBody.safeParse(await req.json())
  if (!parsed.success) return Response.json({ ok: false, code: 'BAD_REQUEST' }, { status: 400 })
  // …
}
```
