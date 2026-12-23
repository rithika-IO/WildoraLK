import {
  formatSriLankanMobile,
  LICENCE_STATUSES,
  licenceQueueQuerySchema,
  messageFor,
} from '@wildoralk/shared'
import { Banner, Button } from '@wildoralk/ui'
import type { FormEvent } from 'react'
import { Link, useSearchParams } from 'react-router'
import { useLicenceQueue } from '../../hooks/useLicences.ts'
import { formatDateTime } from '../../lib/dates.ts'
import { STATUS_LABELS } from './labels.ts'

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

  function submitSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const value = new FormData(event.currentTarget).get('search')
    go({ search: typeof value === 'string' ? value.trim() : '' })
  }

  const pages = data ? Math.max(1, Math.ceil(data.total / data.limit)) : 1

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

      <form onSubmit={submitSearch} role="search" className="flex gap-2">
        <input
          key={query.search} // a new key resets the box when the URL changes (Back button)
          name="search"
          type="search"
          defaultValue={query.search}
          aria-label="Search by name, phone, licence or permit"
          placeholder="Name, phone, licence or permit"
          maxLength={100}
          className="w-full rounded-xl border border-ink-muted/50 bg-white px-4 py-3 outline-none focus:ring-2 focus:ring-forest-600"
        />
        <div className="w-28 shrink-0">
          <Button type="submit" variant="secondary">
            Search
          </Button>
        </div>
      </form>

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
        <div
          className={`relative overflow-x-auto rounded-2xl bg-white shadow-card ${isPlaceholderData ? 'opacity-60' : ''}`}
        >
          <table className="w-full text-left whitespace-nowrap">
            <thead className="border-b border-sand-200 text-sm text-ink-muted">
              <tr>
                {['Driver', 'DWC licence', 'Jeep permit', 'Submitted'].map((heading) => (
                  <th key={heading} scope="col" className="px-4 py-3 font-medium">
                    {heading}
                  </th>
                ))}
                <th scope="col" className="px-4 py-3">
                  <span className="sr-only">Action</span>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-sand-100">
              {data.items.map((item) => (
                <tr key={item.driverId}>
                  <td className="px-4 py-3">
                    <span className="block font-medium">{item.fullName}</span>
                    <span className="text-sm text-ink-muted">
                      {item.phone ? formatSriLankanMobile(item.phone) : 'No phone'}
                    </span>
                  </td>
                  <td className="px-4 py-3">{item.licenceNo}</td>
                  <td className="px-4 py-3">{item.jeepPermitNo ?? 'Not given'}</td>
                  <td className="px-4 py-3 text-sm">{formatDateTime(item.submittedAt)}</td>
                  <td className="px-4 py-3 text-right">
                    <Link
                      to={`/licences/${item.driverId}`}
                      aria-label={`Review ${item.fullName}`}
                      className="font-semibold text-forest-700 underline"
                    >
                      Review
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}

      {data && (pages > 1 || query.page > 1) ? (
        <nav aria-label="Pages" className="flex items-center justify-between gap-4">
          <Button
            variant="secondary"
            className="sm:w-auto"
            disabled={query.page <= 1}
            onClick={() => go({ page: Math.min(query.page - 1, pages) })}
          >
            Previous
          </Button>
          <span className="shrink-0 text-sm text-ink-muted">
            Page {query.page} of {pages}
          </span>
          <Button
            variant="secondary"
            className="sm:w-auto"
            disabled={query.page >= pages}
            onClick={() => go({ page: query.page + 1 })}
          >
            Next
          </Button>
        </nav>
      ) : null}
    </div>
  )
}
