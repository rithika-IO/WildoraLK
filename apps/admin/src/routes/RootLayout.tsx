import { useAuth } from '@wildoralk/ui/auth'
import { Link, Outlet } from 'react-router'

/** Shared frame for every page: header with the signed-in admin, then the current page. */
export function RootLayout() {
  const { state, signOut } = useAuth()

  return (
    <div className="min-h-dvh">
      <header className="bg-forest-900 text-cream">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-4 px-4 py-4">
          <Link to="/" className="font-display text-xl font-semibold">
            WildoraLK <span className="text-sm font-normal text-forest-200">Admin console</span>
          </Link>
          {state.status === 'signedIn' ? (
            <div className="flex items-center gap-4 text-sm">
              <span className="text-forest-200">{state.me.user.fullName}</span>
              <button type="button" onClick={() => void signOut()} className="underline">
                Log out
              </button>
            </div>
          ) : null}
        </div>
      </header>
      <main className="mx-auto max-w-5xl px-4 py-8">
        <Outlet />
      </main>
    </div>
  )
}
