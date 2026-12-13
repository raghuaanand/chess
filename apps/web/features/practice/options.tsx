'use client'
import * as React from 'react'
import { useRouter } from 'next/navigation'
import { toast } from 'sonner'
import { cn } from '@chess/ui'

export const LEVEL_LABELS: Record<number, string> = {
  1: 'about 400',
  2: 'about 800',
  3: 'about 1100',
  4: 'about 1350',
  5: 'about 1600',
  6: 'about 1900',
  7: 'about 2200',
  8: 'about 2500',
  9: 'about 2800',
  10: 'Max',
}

export type ColourPick = 'w' | 'b' | 'random'

export function LevelPicker({ value, onChange }: { value: number; onChange: (v: number) => void }) {
  return (
    <div>
      <div className="mb-1.5 text-sm font-medium">Computer level</div>
      <div className="grid grid-cols-5 gap-1.5" role="radiogroup" aria-label="Computer level">
        {Array.from({ length: 10 }, (_, i) => i + 1).map((l) => (
          <button
            key={l}
            type="button"
            role="radio"
            aria-checked={value === l}
            onClick={() => onChange(l)}
            className={cn(
              'rounded-md border px-1 py-1.5 text-center text-xs',
              value === l ? 'border-accent bg-accent/15' : 'border-border bg-surface text-muted hover:text-text',
            )}
          >
            <div className="text-sm font-semibold">{l}</div>
            {LEVEL_LABELS[l]}
          </button>
        ))}
      </div>
    </div>
  )
}

export function Segmented<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string
  value: T
  options: { v: T; label: string; disabled?: boolean }[]
  onChange: (v: T) => void
}) {
  return (
    <div>
      <div className="mb-1.5 text-sm font-medium">{label}</div>
      <div className="flex gap-1.5" role="radiogroup" aria-label={label}>
        {options.map((o) => (
          <button
            key={o.v}
            type="button"
            role="radio"
            aria-checked={value === o.v}
            disabled={o.disabled}
            onClick={() => onChange(o.v)}
            className={cn(
              'h-9 flex-1 rounded-md border text-sm disabled:opacity-40',
              value === o.v ? 'border-accent bg-accent/15' : 'border-border bg-surface text-muted hover:text-text',
            )}
          >
            {o.label}
          </button>
        ))}
      </div>
    </div>
  )
}

export const pickColour = (c: ColourPick): 'w' | 'b' => (c === 'random' ? (Math.random() < 0.5 ? 'w' : 'b') : c)

/** POST /api/practice and open the session. */
export function useStartPractice() {
  const router = useRouter()
  const [busy, setBusy] = React.useState(false)
  const start = async (body: unknown) => {
    setBusy(true)
    try {
      const r = await fetch('/api/practice', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })
      const j = (await r.json().catch(() => ({}))) as { practiceId?: string; message?: string }
      if (!r.ok || !j.practiceId) {
        toast.error(j.message ?? 'Could not start practice')
        return
      }
      router.push(`/practice/${j.practiceId}`)
    } finally {
      setBusy(false)
    }
  }
  return { start, busy }
}
