import type { HealthReport } from '@wildoralk/shared'

interface ApiStatusCardProps {
  apiUrl: string
  health: HealthReport | undefined
  isLoading: boolean
  error: Error | null
}

/**
 * Shows whether this app can reach the WildoraLK API and its database. Purely presentational:
 * each app fetches the data itself and passes it in, so this works with any data library.
 */
export function ApiStatusCard({ apiUrl, health, isLoading, error }: ApiStatusCardProps) {
  let tone = 'bg-sand-100 text-ink-muted'
  let label = 'Checking...'
  let detail = `Contacting ${apiUrl}`

  if (error) {
    tone = 'bg-danger-50 text-danger-700'
    label = 'API unreachable'
    detail = `${error.message}. Is the API running on ${apiUrl}?`
  } else if (health?.status === 'ok') {
    tone = 'bg-forest-100 text-forest-800'
    label = 'Connected'
    detail = `API and database are up (PostGIS ${health.postgis ?? 'unknown'}).`
  } else if (health) {
    tone = 'bg-accent-300 text-accent-700'
    label = 'Database down'
    detail = 'The API is running but cannot reach PostgreSQL. Try npm run db:up.'
  }

  return (
    <section
      aria-live="polite"
      aria-busy={isLoading}
      className="rounded-2xl bg-white p-6 shadow-card"
    >
      <h2 className="font-display text-lg font-semibold text-ink">API status</h2>
      <p className={`mt-3 inline-block rounded-full px-3 py-1 text-sm font-medium ${tone}`}>
        {label}
      </p>
      <p className="mt-3 text-sm text-ink-muted">{detail}</p>
    </section>
  )
}
