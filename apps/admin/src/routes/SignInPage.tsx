import { Banner, Button, PasswordSignInForm } from '@wildoralk/ui'
import { useAuth } from '@wildoralk/ui/auth'
import { Navigate, useLocation } from 'react-router'
import { api } from '../lib/api.ts'

/** Admin console sign-in. Admin accounts are made with `npm run admin:create`, not here. */
export function SignInPage() {
  const { state, signIn, signOut } = useAuth()
  const location = useLocation()
  const from = (location.state as { from?: string } | null)?.from ?? '/'

  if (state.status === 'signedIn') return <Navigate to={from} replace />

  return (
    <div className="mx-auto max-w-md rounded-2xl bg-white p-6 shadow-card sm:p-8">
      <h1 className="font-display text-2xl font-semibold text-forest-900">Admin sign-in</h1>
      <p className="mt-2 mb-6 text-ink-muted">For the WildoraLK team only. Sign-ins are logged.</p>
      {state.status === 'wrongRole' ? (
        <div className="space-y-4">
          <Banner
            tone="error"
            message={`You are signed in as a ${state.me.user.role}, which cannot use the admin console.`}
          />
          <Button variant="secondary" onClick={() => void signOut()}>
            Log out
          </Button>
        </div>
      ) : (
        <PasswordSignInForm login={api.loginAdmin} onSignedIn={signIn} />
      )}
    </div>
  )
}
