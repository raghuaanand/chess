/** Shared motion presets (DESIGN.md §4). Components must also respect prefers-reduced-motion. */
export const MOTION = {
  pieceMs: 150,
  barMs: 300,
  modal: { duration: 0.18, ease: 'easeOut' as const },
  popupSpring: { type: 'spring' as const, stiffness: 380, damping: 30 },
  pageFade: { duration: 0.16 },
}

export function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
}
