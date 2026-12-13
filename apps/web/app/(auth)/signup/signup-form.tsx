'use client'
import * as React from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Button, Card, CardDescription, CardTitle, Input, Label } from '@chess/ui'
import { authClient } from '@/lib/auth/client'
import { useUsernameCheck } from '@/lib/use-username-check'

export function SignupForm({ googleEnabled }: { googleEnabled: boolean }) {
  const router = useRouter()
  const [form, setForm] = React.useState({ email: '', password: '', username: '' })
  const [error, setError] = React.useState<string | null>(null)
  const [submitting, setSubmitting] = React.useState(false)
  const check = useUsernameCheck(form.username)
  const passwordOk = form.password.length >= 10

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    if (check.state !== 'available') return setError(check.message ?? 'Choose a valid username')
    if (!passwordOk) return setError('Use at least 10 characters for your password')
    setSubmitting(true)
    const { error: err } = await authClient.signUp.email({
      email: form.email,
      password: form.password,
      name: form.username,
      username: form.username,
    })
    setSubmitting(false)
    if (err) {
      const msg = err.code === 'USERNAME_IS_ALREADY_TAKEN' ? 'That username is taken.' : err.message
      return setError(err.status === 429 ? 'Too many sign-ups from here. Try again later.' : (msg ?? 'Sign-up failed'))
    }
    router.push('/onboarding')
    router.refresh()
  }

  return (
    <Card>
      <CardTitle>Create your account</CardTitle>
      <CardDescription className="mt-1">Play friends, get a rating and review every game.</CardDescription>
      <form onSubmit={submit} className="mt-6 space-y-4" noValidate>
        <div className="space-y-1.5">
          <Label htmlFor="username">Username</Label>
          <Input
            id="username"
            autoComplete="username"
            value={form.username}
            onChange={(e) => setForm((f) => ({ ...f, username: e.target.value }))}
            aria-invalid={check.state === 'taken' || check.state === 'invalid'}
            aria-describedby="username-help"
          />
          <p id="username-help" className={check.state === 'available' ? 'text-xs text-success' : 'text-xs text-muted'} aria-live="polite">
            {check.state === 'idle' ? '3–20 letters, digits, _ or -' : check.state === 'checking' ? 'Checking…' : check.message}
          </p>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="email">Email</Label>
          <Input
            id="email"
            type="email"
            autoComplete="email"
            value={form.email}
            onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="password">Password</Label>
          <Input
            id="password"
            type="password"
            autoComplete="new-password"
            value={form.password}
            onChange={(e) => setForm((f) => ({ ...f, password: e.target.value }))}
          />
          <p className="text-xs text-muted">At least 10 characters.</p>
        </div>
        {error ? (
          <p role="alert" className="text-sm text-danger">
            {error}
          </p>
        ) : null}
        <Button type="submit" className="w-full" disabled={submitting}>
          {submitting ? 'Creating account…' : 'Sign up'}
        </Button>
        {googleEnabled ? (
          <Button
            type="button"
            variant="secondary"
            className="w-full"
            onClick={() => authClient.signIn.social({ provider: 'google', callbackURL: '/onboarding' })}
          >
            Continue with Google
          </Button>
        ) : null}
      </form>
      <p className="mt-4 text-center text-sm text-muted">
        Already have an account?{' '}
        <Link href="/login" className="text-accent hover:underline">
          Log in
        </Link>
      </p>
    </Card>
  )
}
