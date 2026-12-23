import { messageFor } from '@wildoralk/shared'
import { Banner, Button } from '@wildoralk/ui'
import { useState } from 'react'
import { useRules } from '../../hooks/useRules.ts'
import { RulesForm } from './RulesForm.tsx'

/** A-04 (US18): caps, turn length, speed limits and the other values every jeep follows. */
export function RulesPage() {
  const { data, error, isPending, isFetching, refetch } = useRules()
  const [reloads, setReloads] = useState(0)

  async function reload() {
    const result = await refetch()
    if (result.isSuccess) setReloads((n) => n + 1) // the new key clears everything typed
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-3xl font-semibold text-forest-900">Rules and caps</h1>
        <p className="mt-2 max-w-2xl text-ink-muted">
          These values apply to every jeep in the park. Changes to caps and turn lengths apply to
          new sightings only, so no jeep loses its place in a queue.
        </p>
      </div>
      {isPending ? <p className="text-ink-muted">Loading...</p> : null}
      {error ? (
        <>
          <Banner tone="error" message={messageFor(error)} />
          <Button className="sm:w-auto" loading={isFetching} onClick={() => void reload()}>
            Try again
          </Button>
        </>
      ) : null}
      {data ? (
        <RulesForm key={reloads} rules={data} onReload={reload} reloading={isFetching} />
      ) : null}
    </div>
  )
}
