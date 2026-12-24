import { ApiError, messageFor } from '@wildoralk/shared'
import { Banner, Button } from '@wildoralk/ui'
import { useState, type ReactNode } from 'react'
import { Link, useParams } from 'react-router'
import { Card } from '../../components/Card.tsx'
import type { RecordHooks } from '../../hooks/useRecords.ts'

interface PageFrameProps {
  back: { to: string; label: string }
  title: string
  children: ReactNode
}

export function PageFrame({ back, title, children }: PageFrameProps) {
  return (
    <div className="max-w-xl space-y-6">
      <Link to={back.to} className="inline-block text-forest-700 underline">
        {back.label}
      </Link>
      <h1 className="font-display text-3xl font-semibold text-forest-900">{title}</h1>
      {children}
    </div>
  )
}

interface EditRecordProps<Item extends { version: number }, Edit> {
  hooks: RecordHooks<Item, Edit>
  back: PageFrameProps['back']
  title: (item: Item) => string
  form: (item: Item, save: (body: Edit) => Promise<unknown>) => ReactNode
  footer?: (item: Item) => ReactNode
}

/** Loads one record, shows its form, and says when it is saved. The id comes from the URL. */
export function EditRecord<Item extends { version: number }, Edit>({
  hooks,
  back,
  title,
  form,
  footer,
}: EditRecordProps<Item, Edit>) {
  const { id = '' } = useParams()
  const { data, error, isPending, isFetching, refetch } = hooks.useOne(id)
  const save = hooks.useSave(id)
  const [reloads, setReloads] = useState(0)

  // A problem with one field is fixed in the form; anything else may need the latest record.
  const stuck = save.error && !(save.error instanceof ApiError && save.error.fields.length > 0)

  async function reload() {
    const result = await refetch()
    if (!result.isSuccess) return
    save.reset()
    setReloads((n) => n + 1)
  }

  return (
    <PageFrame back={back} title={data ? title(data) : 'Loading...'}>
      {error ? <Banner tone="error" message={messageFor(error)} /> : null}
      {save.isSuccess ? <Banner tone="info" message="Saved." /> : null}
      {data && !isPending ? (
        <Card title="Details">
          {/* A new version gives the form a new key, so it starts again from the saved values. */}
          <div key={`${data.version}-${reloads}`}>{form(data, save.mutateAsync)}</div>
        </Card>
      ) : null}
      {error || stuck ? (
        <Button variant="secondary" loading={isFetching} onClick={() => void reload()}>
          Discard my changes and reload
        </Button>
      ) : null}
      {data && footer ? footer(data) : null}
    </PageFrame>
  )
}
