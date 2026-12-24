import { ApiStatusCard } from '@wildoralk/ui'
import { useSignedInMe } from '@wildoralk/ui/auth'
import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { useHealth } from '../hooks/useHealth.ts'
import { API_URL } from '../lib/api.ts'

export function HomePage() {
  const { data, isLoading, error } = useHealth()
  const me = useSignedInMe()

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-3xl font-semibold text-forest-900">Admin console</h1>
        <p className="mt-2 text-ink-muted">
          Signed in as {me?.user.email}. Appeals will appear here later.
        </p>
      </div>
      <LinkCard to="/licences" title="Licence requests">
        Check new drivers, and approve, reject or suspend licences.
      </LinkCard>
      <LinkCard to="/drivers" title="Drivers">
        Edit contact details, renew a licence or change a driver's jeep.
      </LinkCard>
      <LinkCard to="/jeeps" title="Jeeps">
        Register, edit or retire jeeps.
      </LinkCard>
      <LinkCard to="/operators" title="Operators">
        Add, edit or suspend safari operators.
      </LinkCard>
      <LinkCard to="/rules" title="Rules and caps">
        Set jeep caps, turn lengths, speed limits and session capacity.
      </LinkCard>
      <ApiStatusCard apiUrl={API_URL} health={data} isLoading={isLoading} error={error} />
    </div>
  )
}

function LinkCard({ to, title, children }: { to: string; title: string; children: ReactNode }) {
  return (
    <Link
      to={to}
      className="block rounded-2xl bg-white p-6 shadow-card hover:ring-2 hover:ring-forest-600"
    >
      <h2 className="font-display text-lg font-semibold text-ink">{title}</h2>
      <p className="mt-1 text-sm text-ink-muted">{children}</p>
    </Link>
  )
}
