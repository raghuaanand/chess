'use client'
import * as React from 'react'
import { useRouter } from 'next/navigation'
import { toast } from 'sonner'
import { Button, Card, Input, Label, cn } from '@chess/ui'
import type { OnboardingLevel } from '@chess/protocol'
import { authClient } from '@/lib/auth/client'
import { useUsernameCheck } from '@/lib/use-username-check'
import { errorText } from '@/lib/error-text'

type Level = { id: OnboardingLevel; label: string; description: string; rating: number }

export function LevelPicker({ levels, needsUsername }: { levels: Level[]; needsUsername: boolean }) {
  const router = useRouter()
  const [busy, setBusy] = React.useState<OnboardingLevel | null>(null)
  const [username, setUsername] = React.useState('')
  const check = useUsernameCheck(username)

  const choose = async (level: OnboardingLevel) => {
    if (needsUsername) {
      if (check.state !== 'available') return toast.error(check.message ?? 'Pick a username first')
      const { error } = await authClient.updateUser({ username })
      if (error) return toast.error(error.message ?? 'Could not save username')
    }
    setBusy(level)
    const res = await fetch('/api/onboarding/level', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ level }),
    })
    setBusy(null)
    if (!res.ok && res.status !== 409) {
      const body = (await res.json().catch(() => ({}))) as { code?: string }
      return toast.error(errorText(body.code ?? 'INTERNAL'))
    }
    router.push('/')
    router.refresh()
  }

  return (
    <div className="mx-auto max-w-3xl">
      <h1 className="text-3xl font-semibold">What&apos;s your level?</h1>
      <p className="mt-2 text-muted">
        This sets your starting rating. It&apos;s provisional, so it moves quickly over your first 5 rated games until it fits you.
      </p>
      {needsUsername ? (
        <Card className="mt-6 space-y-1.5">
          <Label htmlFor="username">Choose a username</Label>
          <Input id="username" value={username} onChange={(e) => setUsername(e.target.value)} />
          <p className="text-xs text-muted" aria-live="polite">
            {check.state === 'idle' ? '3–20 letters, digits, _ or -' : check.message}
          </p>
        </Card>
      ) : null}
      <div className="mt-6 grid gap-3 sm:grid-cols-2">
        {levels.map((l) => (
          <button
            key={l.id}
            type="button"
            disabled={busy !== null}
            onClick={() => choose(l.id)}
            className={cn(
              'rounded-lg border border-border bg-surface p-5 text-left transition hover:border-accent hover:shadow-[var(--glow-accent)] focus-visible:outline-2 focus-visible:outline-focus-ring disabled:opacity-60',
              busy === l.id && 'border-accent',
            )}
          >
            <div className="flex items-baseline justify-between gap-2">
              <span className="text-lg font-semibold">{l.label}</span>
              <span className="tabular-nums text-sm text-muted">starts at {l.rating}?</span>
            </div>
            <p className="mt-1 text-sm text-muted">{l.description}</p>
          </button>
        ))}
      </div>
      <div className="mt-6 text-center">
        <Button variant="ghost" disabled={busy !== null} onClick={() => choose('beginner')}>
          Skip for now (start as Beginner)
        </Button>
      </div>
    </div>
  )
}
