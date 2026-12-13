'use client'
import { useQuery } from '@tanstack/react-query'
import { rest } from '@chess/protocol'

/** Current user (GET /api/me); null when signed out. */
export function useMe() {
  return useQuery({
    queryKey: ['me'],
    queryFn: async () => {
      const res = await fetch('/api/me', { cache: 'no-store' })
      if (res.status === 401) return null
      if (!res.ok) throw new Error('failed to load /api/me')
      return rest.MeResponse.parse(await res.json())
    },
    staleTime: 30_000,
  })
}
