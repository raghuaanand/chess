'use client'
import * as React from 'react'
import { Username } from '@chess/protocol'
import { usernameProblem } from './username-text'

export type UsernameCheck = { state: 'idle' | 'checking' | 'available' | 'taken' | 'invalid'; message?: string }

/** Checks the protocol rules locally, then asks the server (debounced 300 ms). */
export function useUsernameCheck(username: string): UsernameCheck {
  const [result, setResult] = React.useState<UsernameCheck>({ state: 'idle' })
  React.useEffect(() => {
    if (!username) return setResult({ state: 'idle' })
    const local = Username.safeParse(username)
    if (!local.success) return setResult({ state: 'invalid', message: usernameProblem(username) ?? 'Not allowed' })
    setResult({ state: 'checking' })
    const ctrl = new AbortController()
    const id = window.setTimeout(async () => {
      try {
        const res = await fetch(`/api/usernames/${encodeURIComponent(username)}`, { signal: ctrl.signal })
        const body = (await res.json()) as { available?: boolean; reason?: string }
        setResult(body.available ? { state: 'available', message: 'Available' } : { state: 'taken', message: body.reason ?? 'Not available' })
      } catch {
        if (!ctrl.signal.aborted) setResult({ state: 'idle' })
      }
    }, 300)
    return () => {
      ctrl.abort()
      window.clearTimeout(id)
    }
  }, [username])
  return result
}
