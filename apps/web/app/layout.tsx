import type { Metadata } from 'next'
import { Inter, JetBrains_Mono } from 'next/font/google'
import './globals.css'
import { Providers } from './providers'
import { Nav } from '@/components/shell/nav'
import { getSessionUser } from '@/lib/auth/session'

const inter = Inter({ subsets: ['latin'], variable: '--font-inter', display: 'swap' })
const mono = JetBrains_Mono({ subsets: ['latin'], variable: '--font-jetbrains', display: 'swap' })

export const metadata: Metadata = {
  title: { default: 'Chess', template: '%s · Chess' },
  description: 'Play friends live, see who is winning, review every game, and practise from any position.',
}

// Runs before paint so the saved theme never flashes.
const themeScript = `try{var t=localStorage.getItem('theme');if(t==='light'){document.documentElement.classList.remove('dark');document.documentElement.classList.add('light')}}catch(e){}`

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const user = await getSessionUser()
  const live = Boolean(user?.onboarded && user.username)
  return (
    <html lang="en" className={`dark ${inter.variable} ${mono.variable}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body>
        <Providers signedIn={live}>
          <Nav user={user ? { username: user.displayUsername, image: user.image, onboarded: user.onboarded } : null} />
          <main className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6">{children}</main>
        </Providers>
      </body>
    </html>
  )
}
