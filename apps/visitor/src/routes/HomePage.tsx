import { ApiStatusCard } from '@wildoralk/ui'
import { useSignedInMe } from '@wildoralk/ui/auth'
import { useHealth } from '../hooks/useHealth.ts'
import { API_URL } from '../lib/api.ts'

export function HomePage() {
  const { data, isLoading, error } = useHealth()
  const me = useSignedInMe()

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-3xl font-semibold text-forest-900">
          {me ? `Welcome, ${me.user.fullName}` : 'Plan a fairer safari'}
        </h1>
        <p className="mt-2 text-ink-muted">
          Operators, booking requests and your live trip will appear here.
        </p>
      </div>
      <ApiStatusCard apiUrl={API_URL} health={data} isLoading={isLoading} error={error} />
    </div>
  )
}
