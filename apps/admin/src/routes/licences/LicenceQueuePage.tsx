import {
  LICENCE_STATUSES,
  licenceQueueQuerySchema,
  messageFor,
  type LicenceQueueItem,
} from '@wildoralk/shared'
import { Banner } from '@wildoralk/ui'
import { useSearchParams } from 'react-router'
import { DataTable, type Column } from '../../components/DataTable.tsx'
import { NameAndPhone } from '../../components/NameAndPhone.tsx'
import { Pagination } from '../../components/Pagination.tsx'
import { SearchBox } from '../../components/SearchBox.tsx'
import { useLicenceQueue } from '../../hooks/useLicences.ts'
import { formatDateTime } from '../../lib/dates.ts'
import { STATUS_LABELS } from './labels.ts'

const columns: Column<LicenceQueueItem>[] = [
  { heading: 'Driver', cell: (item) => <NameAndPhone {...item} /> },
  { heading: 'DWC licence', cell: (item) => item.licenceNo },
  { heading: 'Jeep permit', cell: (item) => item.jeepPermitNo ?? 'Not given' },
  { heading: 'Submitted', cell: (item) => formatDateTime(item.submittedAt) },
]

/**
 * A-02. The tab, search and page live in the URL, not in component state, so Back, reload and
 * sharing a link all keep the admin's place in the queue.
 */
export function LicenceQueuePage() {
  const [params, setParams] = useSearchParams()
  // The URL can be edited by hand; anything invalid falls back to the defaults.
  const parsed = licenceQueueQuerySchema.safeParse(Object.fromEntries(params))
  const query = parsed.success ? parsed.data : licenceQueueQuerySchema.parse({})
  const { data, error, isPending, isPlaceholderData } = useLicenceQueue(query)

  function go(next: Partial<typeof query>) {
    const merged = { status: query.status, search: query.search, page: 1, ...next }
    setParams({
      status: merged.status,
      ...(merged.search && { search: merged.search }),
      ...(merged.page > 1 && { page: String(merged.page) }),
    })
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-3xl font-semibold text-forest-900">Licence requests</h1>
        <p className="mt-2 text-ink-muted">Pending requests are listed oldest first.</p>
      </div>

      <nav aria-label="Licence status" className="flex flex-wrap gap-2">
        {LICENCE_STATUSES.map((status) => {
          const current = status === query.status
          return (
            <button
              key={status}
              type="button"
              aria-current={current ? 'page' : undefined}
              onClick={() => go({ status })}
              className={`rounded-full px-4 py-2 text-sm font-medium ${
                current ? 'bg-forest-900 text-cream' : 'bg-white text-ink hover:bg-forest-50'
              }`}
            >
              {STATUS_LABELS[status]}
              {data ? ` (${data.counts[status]})` : ''}
            </button>
          )
        })}
      </nav>

      <SearchBox
        value={query.search}
        hint="Name, phone, licence or permit"
        onSearch={(search) => go({ search })}
      />

      {error ? <Banner tone="error" message={messageFor(error)} /> : null}
      {isPending ? <p className="text-ink-muted">Loading requests...</p> : null}

      {data && data.items.length === 0 ? (
        <p className="rounded-2xl bg-white p-6 text-ink-muted shadow-card">
          {query.search
            ? `No ${query.status} driver matches "${query.search}".`
            : `No ${query.status} drivers.`}
        </p>
      ) : null}

      {data && data.items.length > 0 ? (
        <DataTable
          items={data.items}
          columns={columns}
          action={(item) => ({
            to: `/licences/${item.driverId}`,
            label: 'Review',
            name: item.fullName,
          })}
          stale={isPlaceholderData}
        />
      ) : null}

      {data ? (
        <Pagination
          page={query.page}
          limit={data.limit}
          total={data.total}
          onPage={(page) => go({ page })}
        />
      ) : null}
    </div>
  )
}
