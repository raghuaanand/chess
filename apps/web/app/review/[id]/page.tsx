import { Card, CardTitle } from '@chess/ui'

export const metadata = { title: 'Game review' }

/** Placeholder: built by W2 (spec 06). */
export default async function ReviewPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  return (
    <Card>
      <CardTitle>Game review</CardTitle>
      <p className="mt-2 text-sm text-muted">The review for game {id} will appear here.</p>
    </Card>
  )
}
