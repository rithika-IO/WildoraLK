import { PasswordSignInForm } from '@wildoralk/ui'
import { useAuth } from '@wildoralk/ui/auth'
import { Link, Navigate } from 'react-router'
import { api } from '../lib/api.ts'
import { AuthCard } from './AuthCard.tsx'

/** V-02: visitor sign-in with email and password. */
export function SignInPage() {
  const { state, signIn } = useAuth()
  if (state.status === 'signedIn') return <Navigate to="/" replace />

  return (
    <AuthCard title="Sign in" intro="Welcome back. Sign in to see your trips and requests.">
      <PasswordSignInForm
        login={api.loginVisitor}
        onSignedIn={signIn}
        footer={
          <p className="text-center text-sm text-ink-muted">
            New to WildoraLK?{' '}
            <Link to="/sign-up" className="font-semibold text-forest-700 underline">
              Create an account
            </Link>
          </p>
        }
      />
    </AuthCard>
  )
}
