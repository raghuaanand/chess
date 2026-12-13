import { requirePageUser } from '@/lib/auth/session'
import { SearchResults } from './search-results'

export const metadata = { title: 'Find players' }

export default async function SearchPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  await requirePageUser('/search')
  const { q } = await searchParams
  return (
    <div className="mx-auto max-w-2xl">
      <h1 className="text-2xl font-semibold">Find players</h1>
      <SearchResults initialQuery={q ?? ''} />
    </div>
  )
}
