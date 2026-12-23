import { ApiStatusCard } from '@wildoralk/ui'
import { useSignedInMe } from '@wildoralk/ui/auth'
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
          Signed in as {me?.user.email}. Park rules and appeals will appear here later.
        </p>
      </div>
      <Link
        to="/licences"
        className="block rounded-2xl bg-white p-6 shadow-card hover:ring-2 hover:ring-forest-600"
      >
        <h2 className="font-display text-lg font-semibold text-ink">Licence requests</h2>
        <p className="mt-1 text-sm text-ink-muted">
          Check new drivers, and approve, reject or suspend licences.
        </p>
      </Link>
      <ApiStatusCard apiUrl={API_URL} health={data} isLoading={isLoading} error={error} />
    </div>
  )
}
