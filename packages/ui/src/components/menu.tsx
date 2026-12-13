'use client'
import * as React from 'react'
import { DropdownMenu as M, Tabs as T, Switch as S, Avatar as A } from 'radix-ui'
import { cn } from '../lib/cn'

export const DropdownMenu = M.Root
export const DropdownMenuTrigger = M.Trigger
export function DropdownMenuContent({ className, ...props }: React.ComponentProps<typeof M.Content>) {
  return (
    <M.Portal>
      <M.Content
        sideOffset={6}
        className={cn('z-50 min-w-44 rounded-md border border-border bg-elevated p-1 shadow-2', className)}
        {...props}
      />
    </M.Portal>
  )
}
export function DropdownMenuItem({ className, ...props }: React.ComponentProps<typeof M.Item>) {
  return (
    <M.Item
      className={cn(
        'flex cursor-pointer select-none items-center gap-2 rounded-sm px-2 py-1.5 text-sm outline-none data-[highlighted]:bg-border/60',
        className,
      )}
      {...props}
    />
  )
}
export const DropdownMenuSeparator = () => <M.Separator className="my-1 h-px bg-border" />

export const Tabs = T.Root
export function TabsList({ className, ...props }: React.ComponentProps<typeof T.List>) {
  return <T.List className={cn('inline-flex gap-1 rounded-md bg-elevated p-1', className)} {...props} />
}
export function TabsTrigger({ className, ...props }: React.ComponentProps<typeof T.Trigger>) {
  return (
    <T.Trigger
      className={cn(
        'rounded-sm px-3 py-1.5 text-sm text-muted data-[state=active]:bg-surface data-[state=active]:text-text data-[state=active]:shadow-1',
        className,
      )}
      {...props}
    />
  )
}
export const TabsContent = T.Content

export function Switch({ className, ...props }: React.ComponentProps<typeof S.Root>) {
  return (
    <S.Root
      className={cn(
        'relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border border-border bg-elevated transition-colors data-[state=checked]:bg-accent focus-visible:outline-2 focus-visible:outline-focus-ring',
        className,
      )}
      {...props}
    >
      <S.Thumb className="block size-5 translate-x-0.5 rounded-full bg-text shadow-1 transition-transform data-[state=checked]:translate-x-5" />
    </S.Root>
  )
}

export function Avatar({ name, src, size = 36, className }: { name: string; src?: string | null; size?: number; className?: string }) {
  return (
    <A.Root
      className={cn('inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-accent/20', className)}
      style={{ width: size, height: size }}
    >
      {src ? <A.Image src={src} alt="" className="size-full object-cover" /> : null}
      <A.Fallback className="text-sm font-semibold uppercase text-accent">{name.slice(0, 2)}</A.Fallback>
    </A.Root>
  )
}
