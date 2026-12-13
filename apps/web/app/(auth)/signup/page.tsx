import { redirect } from 'next/navigation'
import { getSessionUser } from '@/lib/auth/session'
import { SignupForm } from './signup-form'

export const metadata = { title: 'Sign up' }

export default async function SignupPage() {
  if (await getSessionUser()) redirect('/')
  return <SignupForm googleEnabled={Boolean(process.env['GOOGLE_CLIENT_ID'])} />
}
