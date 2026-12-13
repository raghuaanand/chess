/** Review move classes: colour token, symbol and label (our own wording and marks). */
export const CLASS_STYLE: Record<string, { colour: string; symbol: string; label: string }> = {
  brilliant: { colour: 'var(--class-brilliant)', symbol: '!!', label: 'Brilliant' },
  great: { colour: 'var(--class-great)', symbol: '!', label: 'Great' },
  best: { colour: 'var(--class-best)', symbol: '★', label: 'Best' },
  excellent: { colour: 'var(--class-excellent)', symbol: '✓', label: 'Excellent' },
  good: { colour: 'var(--class-good)', symbol: '•', label: 'Good' },
  book: { colour: 'var(--class-book)', symbol: 'B', label: 'Book' },
  inaccuracy: { colour: 'var(--class-inaccuracy)', symbol: '?!', label: 'Inaccuracy' },
  mistake: { colour: 'var(--class-mistake)', symbol: '?', label: 'Mistake' },
  miss: { colour: 'var(--class-miss)', symbol: '✗', label: 'Miss' },
  blunder: { colour: 'var(--class-blunder)', symbol: '??', label: 'Blunder' },
  forced: { colour: 'var(--class-forced)', symbol: '→', label: 'Forced' },
}

export const CLASS_ORDER = ['brilliant', 'great', 'best', 'excellent', 'good', 'book', 'inaccuracy', 'mistake', 'miss', 'blunder', 'forced'] as const
