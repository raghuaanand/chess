'use client'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { cn } from '@chess/ui'

export function NavLinks({ signedIn, username }: { signedIn: boolean; username: string | null }) {
  const path = usePathname()
  const links = [
    { href: '/', label: 'Play' },
    { href: '/practice', label: 'Practice' },
    ...(signedIn ? [{ href: '/friends', label: 'Friends' }] : []),
    ...(signedIn && username ? [{ href: `/u/${username}`, label: 'Profile' }] : []),
  ]
  return (
    <nav aria-label="Main" className="hidden items-center gap-1 md:flex">
      {links.map((l) => {
        const active = l.href === '/' ? path === '/' : path.startsWith(l.href)
        return (
          <Link
            key={l.href}
            href={l.href}
            aria-current={active ? 'page' : undefined}
            className={cn('rounded-md px-3 py-1.5 text-sm', active ? 'bg-elevated text-text' : 'text-muted hover:text-text')}
          >
            {l.label}
          </Link>
        )
      })}
    </nav>
  )
}
