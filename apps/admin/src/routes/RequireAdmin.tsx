import { useAuth } from '@wildoralk/ui/auth'
import { Navigate, Outlet, useLocation } from 'react-router'

/**
 * Shows the child page only to a signed-in admin; everyone else goes to sign-in. This keeps
 * the console tidy, but it is NOT the security: every /admin API route checks the role on the
 * server (requireRole('admin')), because anything in the browser can be changed by the user.
 */
export function RequireAdmin() {
  const { state } = useAuth()
  const location = useLocation()

  if (state.status === 'loading') {
    return <p className="text-ink-muted">Checking your session...</p>
  }
  if (state.status === 'offline') {
    return <p className="text-danger-700">Error: cannot reach the WildoraLK API. Is it running?</p>
  }
  if (state.status !== 'signedIn') {
    // Remember where they were going, so sign-in can send them back there.
    return <Navigate to="/sign-in" replace state={{ from: location.pathname + location.search }} />
  }
  return <Outlet />
}
