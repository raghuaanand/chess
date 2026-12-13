'use client'
import * as React from 'react'
import { Moon, Sun } from 'lucide-react'

export function ThemeToggle() {
  const [light, setLight] = React.useState(false)
  React.useEffect(() => setLight(document.documentElement.classList.contains('light')), [])
  const toggle = () => {
    const next = !light
    setLight(next)
    const el = document.documentElement
    el.classList.toggle('light', next)
    el.classList.toggle('dark', !next)
    try {
      localStorage.setItem('theme', next ? 'light' : 'dark')
    } catch {
      // storage blocked: the choice lasts for this page only
    }
  }
  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={light ? 'Switch to dark theme' : 'Switch to light theme'}
      className="inline-flex size-9 items-center justify-center rounded-md text-muted hover:bg-elevated hover:text-text"
    >
      {light ? <Moon className="size-4" /> : <Sun className="size-4" />}
    </button>
  )
}
