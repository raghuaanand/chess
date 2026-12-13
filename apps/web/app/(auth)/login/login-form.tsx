'use client'
import * as React from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Button, Card, CardTitle, Input, Label } from '@chess/ui'
import { authClient } from '@/lib/auth/client'

export function LoginForm({ next, googleEnabled }: { next: string; googleEnabled: boolean }) {
  const router = useRouter()
  const [id, setId] = React.useState('')
  const [password, setPassword] = React.useState('')
  const [error, setError] = React.useState<string | null>(null)
  const [busy, setBusy] = React.useState(false)

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setError(null)
    const { error: err } = id.includes('@')
      ? await authClient.signIn.email({ email: id, password })
      : await authClient.signIn.username({ username: id, password })
    setBusy(false)
    if (err) return setError(err.status === 429 ? 'Too many attempts. Try again in 15 minutes.' : 'Wrong username/email or password.')
    router.push(next)
    router.refresh()
  }

  return (
    <Card>
      <CardTitle>Log in</CardTitle>
      <form onSubmit={submit} className="mt-6 space-y-4">
        <div className="space-y-1.5">
          <Label htmlFor="id">Username or email</Label>
          <Input id="id" autoComplete="username" value={id} onChange={(e) => setId(e.target.value)} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="password">Password</Label>
          <Input id="password" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
        </div>
        {error ? (
          <p role="alert" className="text-sm text-danger">
            {error}
          </p>
        ) : null}
        <Button type="submit" className="w-full" disabled={busy || !id || !password}>
          {busy ? 'Logging in…' : 'Log in'}
        </Button>
        {googleEnabled ? (
          <Button type="button" variant="secondary" className="w-full" onClick={() => authClient.signIn.social({ provider: 'google', callbackURL: next })}>
            Continue with Google
          </Button>
        ) : null}
      </form>
      <p className="mt-4 text-center text-sm text-muted">
        New here?{' '}
        <Link href="/signup" className="text-accent hover:underline">
          Create an account
        </Link>
      </p>
    </Card>
  )
}
