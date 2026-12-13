'use client'
import * as React from 'react'
import { useQuery } from '@tanstack/react-query'
import { rest } from '@chess/protocol'

function useDebounced<T>(value: T, ms: number): T {
  const [v, setV] = React.useState(value)
  React.useEffect(() => {
    const id = window.setTimeout(() => setV(value), ms)
    return () => window.clearTimeout(id)
  }, [value, ms])
  return v
}

/** Spec 02: 200 ms debounce, min 2 characters. */
export function usePlayerSearch(q: string) {
  const term = useDebounced(q.trim(), 200)
  return useQuery({
    queryKey: ['search', term],
    enabled: term.length >= 2,
    queryFn: async () => {
      const res = await fetch(`/api/search/users?q=${encodeURIComponent(term)}`, { cache: 'no-store' })
      if (!res.ok) throw new Error(String(res.status))
      return rest.SearchUsersResponse.parse(await res.json()).users
    },
    staleTime: 10_000,
  })
}
