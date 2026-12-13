import { Card, CardTitle } from '@chess/ui'

export const metadata = { title: 'Practice Arena' }

/** Placeholder: built by W2 (spec 07). */
export default function PracticePage() {
  return (
    <Card>
      <CardTitle>Practice Arena</CardTitle>
      <p className="mt-2 text-sm text-muted">Start from any position or a real game and play on against the computer. Coming next.</p>
    </Card>
  )
}
