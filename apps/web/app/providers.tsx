'use client'
import * as React from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { Toaster } from 'sonner'
import { SocketProvider } from '@/lib/socket/provider'
import { ChallengeListener } from '@/features/challenge/challenge-listener'
import { ChallengePopup } from '@/features/challenge/challenge-popup'

export function Providers({ signedIn, children }: { signedIn: boolean; children: React.ReactNode }) {
  const [client] = React.useState(() => new QueryClient({ defaultOptions: { queries: { retry: 1 } } }))
  return (
    <QueryClientProvider client={client}>
      <SocketProvider enabled={signedIn}>
        {children}
        {signedIn ? (
          <>
            <ChallengeListener />
            <ChallengePopup />
          </>
        ) : null}
        <Toaster theme="system" position="bottom-right" richColors closeButton />
      </SocketProvider>
    </QueryClientProvider>
  )
}
