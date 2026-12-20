import { Link, Outlet } from 'react-router'

/** Shared frame for every page: header, then the current page in <Outlet />. */
export function RootLayout() {
  return (
    <div className="min-h-dvh">
      <header className="bg-forest-900 text-cream">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-4">
          <Link to="/" className="font-display text-xl font-semibold">
            WildoraLK
          </Link>
          <span className="text-sm text-forest-200">Admin console (internal)</span>
        </div>
      </header>
      <main className="mx-auto max-w-5xl px-4 py-8">
        <Outlet />
      </main>
    </div>
  )
}
