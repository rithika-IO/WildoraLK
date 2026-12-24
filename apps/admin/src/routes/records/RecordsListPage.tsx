import { messageFor, recordsQuerySchema, type RecordsQuery } from '@wildoralk/shared'
import { Banner } from '@wildoralk/ui'
import { Link, useSearchParams } from 'react-router'
import { DataTable, type Column } from '../../components/DataTable.tsx'
import { Pagination } from '../../components/Pagination.tsx'
import { SearchBox } from '../../components/SearchBox.tsx'
import type { RecordHooks } from '../../hooks/useRecords.ts'

export interface RecordsListProps<Item> {
  title: string
  intro: string
  searchHint: string
  add?: { to: string; label: string }
  useList: RecordHooks<Item, unknown>['useList']
  columns: Column<Item>[]
  link: (item: Item) => { to: string; name: string }
}

/** One list page for all three record types. Search and page live in the URL, as in A-02. */
export function RecordsListPage<Item>(props: RecordsListProps<Item>) {
  const { title, intro, searchHint, add, useList, columns, link } = props
  const [params, setParams] = useSearchParams()
  const parsed = recordsQuerySchema.safeParse(Object.fromEntries(params))
  const query = parsed.success ? parsed.data : recordsQuerySchema.parse({})
  const { data, error, isPending, isPlaceholderData } = useList(query)

  const go = ({ search = query.search, page = 1 }: Partial<RecordsQuery>) =>
    setParams({ ...(search && { search }), ...(page > 1 && { page: String(page) }) })

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-semibold text-forest-900">{title}</h1>
          <p className="mt-2 text-ink-muted">{intro}</p>
        </div>
        {add ? (
          <Link
            to={add.to}
            className="rounded-xl bg-forest-900 px-5 py-3 font-semibold text-cream hover:bg-forest-800"
          >
            {add.label}
          </Link>
        ) : null}
      </div>
      <SearchBox value={query.search} hint={searchHint} onSearch={(search) => go({ search })} />
      {error ? <Banner tone="error" message={messageFor(error)} /> : null}
      {isPending ? <p className="text-ink-muted">Loading...</p> : null}
      {data?.items.length === 0 ? (
        <p className="rounded-2xl bg-white p-6 text-ink-muted shadow-card">
          {query.search ? `Nothing matches "${query.search}".` : 'Nothing here yet.'}
        </p>
      ) : null}
      {data && data.items.length > 0 ? (
        <DataTable
          items={data.items}
          columns={columns}
          action={(item) => ({ ...link(item), label: 'Edit' })}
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
