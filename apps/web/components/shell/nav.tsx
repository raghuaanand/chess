import Link from 'next/link'
import { Crown } from 'lucide-react'
import { NavLinks } from './nav-links'
import { SearchBox } from './search-box'
import { ThemeToggle } from './theme-toggle'
import { UserMenu } from './user-menu'

export function Nav({ user }: { user: { username: string; image: string | null; onboarded: boolean } | null }) {
  return (
    <header className="sticky top-0 z-30 border-b border-border bg-bg/85 backdrop-blur">
      <div className="mx-auto flex h-14 w-full max-w-6xl items-center gap-3 px-4 sm:px-6">
        <Link href="/" className="flex items-center gap-2 font-semibold tracking-tight">
          <Crown className="size-5 text-accent" aria-hidden />
          <span>Chess</span>
        </Link>
        <NavLinks signedIn={Boolean(user?.onboarded)} username={user?.username ?? null} />
        <div className="ml-auto flex items-center gap-2">
          {user?.onboarded ? <SearchBox /> : null}
          <ThemeToggle />
          {user ? (
            <UserMenu username={user.username} image={user.image} />
          ) : (
            <>
              <Link href="/login" className="rounded-md px-3 py-1.5 text-sm hover:bg-elevated">
                Log in
              </Link>
              <Link href="/signup" className="rounded-md bg-accent px-3 py-1.5 text-sm font-medium text-accent-contrast">
                Sign up
              </Link>
            </>
          )}
        </div>
      </div>
    </header>
  )
}
