/** Board colour themes (user setting). Values reference tokens where possible; raw colours allowed here only. */
export type BoardThemeId = 'slate' | 'walnut' | 'ocean' | 'contrast'

export const BOARD_THEMES: Record<BoardThemeId, { label: string; light: string; dark: string }> = {
  slate: { label: 'Slate', light: 'var(--board-light)', dark: 'var(--board-dark)' },
  walnut: { label: 'Walnut', light: '#e9dcc4', dark: '#9a7a56' },
  ocean: { label: 'Ocean', light: '#dce8ee', dark: '#5f8ba3' },
  contrast: { label: 'High contrast', light: '#ffffff', dark: '#3a3a3a' },
}

export const HIGHLIGHTS = {
  lastMove: 'var(--hl-last-move)',
  selected: 'var(--hl-selected)',
  premove: 'var(--hl-premove)',
  check: 'var(--hl-check)',
  dot: 'radial-gradient(circle, var(--legal-dot) 20%, transparent 22%)',
  ring: 'radial-gradient(circle, transparent 60%, var(--legal-dot) 62%)',
} as const
