'use client'
import { defaultPieces } from 'react-chessboard'

const CHOICES = [
  { p: 'q', name: 'Queen' },
  { p: 'r', name: 'Rook' },
  { p: 'b', name: 'Bishop' },
  { p: 'n', name: 'Knight' },
] as const

export function PromotionPicker({
  colour,
  onPick,
  onCancel,
}: {
  colour: 'w' | 'b'
  onPick: (piece: 'q' | 'r' | 'b' | 'n') => void
  onCancel: () => void
}) {
  return (
    <div
      role="dialog"
      aria-label="Choose promotion piece"
      className="absolute inset-0 z-20 flex items-center justify-center bg-black/50"
      onKeyDown={(e) => e.key === 'Escape' && onCancel()}
      onClick={onCancel}
    >
      <div className="flex gap-2 rounded-lg border border-border bg-elevated p-3 shadow-2" onClick={(e) => e.stopPropagation()}>
        {CHOICES.map(({ p, name }) => {
          const render = defaultPieces[`${colour}${p.toUpperCase()}`]
          return (
            <button
              key={p}
              type="button"
              autoFocus={p === 'q'}
              aria-label={name}
              onClick={() => onPick(p)}
              className="size-16 rounded-md p-1 hover:bg-border/60 focus-visible:outline-2 focus-visible:outline-focus-ring"
            >
              {render ? render() : name}
            </button>
          )
        })}
      </div>
    </div>
  )
}
