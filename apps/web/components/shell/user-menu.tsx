'use client'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { LogOut, User, Users } from 'lucide-react'
import { Avatar, DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@chess/ui'
import { authClient } from '@/lib/auth/client'

export function UserMenu({ username, image }: { username: string; image: string | null }) {
  const router = useRouter()
  return (
    <DropdownMenu>
      <DropdownMenuTrigger className="rounded-full focus-visible:outline-2 focus-visible:outline-focus-ring" aria-label="Account menu">
        <Avatar name={username || '?'} src={image} size={32} />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        {username ? (
          <DropdownMenuItem asChild>
            <Link href={`/u/${username}`}>
              <User className="size-4" /> Profile
            </Link>
          </DropdownMenuItem>
        ) : null}
        <DropdownMenuItem asChild>
          <Link href="/friends">
            <Users className="size-4" /> Friends
          </Link>
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem
          onSelect={async () => {
            await authClient.signOut()
            router.push('/')
            router.refresh()
          }}
        >
          <LogOut className="size-4" /> Log out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
